<template>
  <div>
    <div id="sanitized" v-sanitize-html="dirtyHtml" />
    <!-- eslint-disable vue/no-v-html -->
    <div id="all-v-html" v-html="dirtyHtml" />
    <div id="override-v-html" purrrify-profile="paragraphs" v-html="dirtyHtml" />
    <div id="trusted-v-html" :purrrify="false" v-html="'<em class=original>Trusted</em>'" />
  </div>
</template>

<script setup>
const dirtyHtml = '<p>Hello</p>' + '<script>alert(1)<' + '/script>'
</script>
