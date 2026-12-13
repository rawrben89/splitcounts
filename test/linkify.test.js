'use strict';
// Web addresses in notes and comments become safe links; nothing else turns into HTML.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const load = () => import(path.join(__dirname, '..', 'public/js/linkify.js')).then((m) => m.linkify);
const a = (href, text = href) => `<a class="ulink" href="${href}" target="_blank" rel="noopener noreferrer nofollow">${text}</a>`;

test('links http, https and www addresses', async () => {
  const linkify = await load();
  assert.strictEqual(linkify('see https://example.com/a?b=1&c=2 now'), `see ${a('https://example.com/a?b=1&amp;c=2')} now`);
  assert.strictEqual(linkify('http://x.ca'), a('http://x.ca'));
  assert.strictEqual(linkify('www.airbnb.ca/rooms/42'), a('https://www.airbnb.ca/rooms/42', 'www.airbnb.ca/rooms/42'));
  assert.strictEqual(linkify('two: https://a.com and https://b.com'), `two: ${a('https://a.com')} and ${a('https://b.com')}`);
});

test('leaves sentence punctuation and unmatched brackets out of the link', async () => {
  const linkify = await load();
  assert.strictEqual(linkify('Go to https://a.com/x.'), `Go to ${a('https://a.com/x')}.`);
  assert.strictEqual(linkify('(https://a.com/x)'), `(${a('https://a.com/x')})`);
  assert.strictEqual(linkify('https://en.wikipedia.org/wiki/Foo_(bar)'), a('https://en.wikipedia.org/wiki/Foo_(bar)'));
  assert.strictEqual(linkify('really? https://a.com!'), `really? ${a('https://a.com')}!`);
});

test('escapes everything and never links other schemes', async () => {
  const linkify = await load();
  assert.strictEqual(linkify('<b>hi</b> & "x"'), '&lt;b&gt;hi&lt;/b&gt; &amp; &quot;x&quot;');
  assert.strictEqual(linkify('javascript:alert(1)'), 'javascript:alert(1)');
  assert.strictEqual(linkify('data:text/html,<script>'), 'data:text/html,&lt;script&gt;');
  assert.strictEqual(linkify('https://a.com/"onmouseover="x'), `${a('https://a.com/')}&quot;onmouseover=&quot;x`);
  assert.strictEqual(linkify('https://a.com/<img src=x>'), `${a('https://a.com/')}&lt;img src=x&gt;`);
  assert.strictEqual(linkify('line1\nhttps://a.com'), `line1\n${a('https://a.com')}`);
  assert.strictEqual(linkify(null), '');
  assert.strictEqual(linkify('www. and https://'), 'www. and https://');
});
