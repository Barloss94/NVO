import assert from 'node:assert/strict';
import {test} from 'node:test';
import {optimize} from 'svgo';

// Exercise the SVGO CSS selector adapter used during Astro SVG optimization.
// A security override upgrades css-select beyond SVGO's original major range.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><style>g.mark > rect[data-x="yes"] {fill:#008080} g.mark circle:first-child {stroke:#081d37} g.mark rect + path {fill:#f00}</style><g class="mark"><circle cx="5" cy="5" r="3"/><rect data-x="yes" x="1" y="1" width="10" height="10"/><path d="M0 0h8v8z"/></g><rect data-x="no" x="0" y="0" width="3" height="3"/></svg>`;

test('SVG CSS selectors preserve scoped, attribute, pseudo-class and sibling matching', () => {
  const {data} = optimize(svg, {plugins:[{name:'inlineStyles',params:{onlyMatchedOnce:false,removeMatchedSelectors:true}}]});
  assert.match(data, /<circle[^>]*style="stroke:#081d37"/);
  assert.match(data, /<rect data-x="yes"[^>]*style="fill:#008080"/);
  assert.match(data, /<path[^>]*style="fill:#f00"/);
  assert.match(data, /<rect data-x="no"[^>]*\/>/);
  assert.doesNotMatch(data, /<rect data-x="no"[^>]*style=/);
  assert.doesNotMatch(data, /<style>/);
});

test('default optimization preserves viewBox and visual styles', () => {
  const {data} = optimize(svg, {plugins:['preset-default']});
  assert.match(data, /viewBox="0 0 20 20"/);
  assert.match(data, /style="stroke:#081d37"/);
  assert.match(data, /data-x="yes"[^>]*style="fill:(?:teal|#008080)"/);
  assert.match(data, /style="fill:(?:red|#f00)"/);
  assert.doesNotMatch(data, /data-x="no"[^>]*style=/);
});
