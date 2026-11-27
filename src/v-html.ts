import {
  createCompoundExpression,
  createSimpleExpression,
  ElementTypes,
  NodeTypes,
  registerRuntimeHelpers,
  type AttributeNode,
  type DirectiveNode,
  type ExpressionNode,
  type NodeTransform
} from '@vue/compiler-core'
import type { SafeVHtmlOptions } from './types'

type Control = AttributeNode | DirectiveNode

const currentInstance = Symbol('purrrifyCurrentInstance')
registerRuntimeHelpers({ [currentInstance]: 'getCurrentInstance' })

function controlName(prop: Control): string | undefined {
  if (prop.type === NodeTypes.ATTRIBUTE) return prop.name
  if (prop.name === 'bind' && prop.arg?.type === NodeTypes.SIMPLE_EXPRESSION && prop.arg.isStatic) return prop.arg.content
}

function controlValue(control: Control | undefined, fallback: string): ExpressionNode {
  if (!control) return createSimpleExpression(fallback, false)
  if (control.type === NodeTypes.ATTRIBUTE) {
    return createSimpleExpression(control.value ? JSON.stringify(control.value.content) : 'true', false)
  }
  if (!control.exp) throw new Error('[purrrify] Safe v-html controls require a bound expression')
  return control.exp
}

/** Wrap v-html expressions before Vue generates its normal DOM/SSR insertion. */
export function createSafeVHtmlTransform(options: SafeVHtmlOptions = {}): NodeTransform {
  return (node, context) => {
    if (node.type !== NodeTypes.ELEMENT || node.tagType !== ElementTypes.ELEMENT) return
    const html = node.props.find((prop): prop is DirectiveNode => prop.type === NodeTypes.DIRECTIVE && prop.name === 'html')
    if (!html?.exp) return
    const markers = node.props.filter(prop => controlName(prop) === 'purrrify')
    const profiles = node.props.filter(prop => controlName(prop) === 'purrrify-profile')
    if (options.mode !== 'all' && !markers.length && !profiles.length) return
    if (markers.length > 1 || profiles.length > 1) throw new Error('[purrrify] Duplicate safe v-html controls')
    // Object spreads and computed prop names can overwrite innerHTML after
    // v-html is compiled, and have different precedence in Vue DOM/SSR output.
    // Fail closed rather than silently promise sanitization of the wrong value.
    if (node.props.some(prop => prop.type === NodeTypes.DIRECTIVE && prop.name === 'bind'
      && prop.loc.source !== ''
      && (!prop.arg || prop.arg.type !== NodeTypes.SIMPLE_EXPRESSION || !prop.arg.isStatic
        || ['innerHTML', 'inner-html', 'textContent', 'text-content'].includes(prop.arg.content)))) {
      throw new Error('[purrrify] Safe v-html cannot be combined with object/computed v-bind or innerHTML/textContent bindings; use explicit attribute bindings')
    }
    if (node.ns !== 0 || ['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noscript', 'plaintext'].includes(node.tag)) {
      throw new Error('[purrrify] Safe v-html requires a normal HTML container')
    }
    const enabled = controlValue(markers[0], 'true')
    const profile = controlValue(profiles[0], JSON.stringify(options.profile) ?? 'undefined')
    html.exp = createCompoundExpression([
      `${context.helperString(currentInstance)}().appContext.config.globalProperties.$purrrifyHtml((`,
      html.exp, '), (', profile, '), (', enabled, '))'
    ])
    node.props = node.props.filter(prop => !markers.includes(prop) && !profiles.includes(prop))
  }
}
