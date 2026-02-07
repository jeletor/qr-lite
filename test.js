#!/usr/bin/env node
'use strict';

const QRCode = require('./qr-lite.js');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    passed++;
    console.log(`  ✅ ${message}`);
  } else {
    failed++;
    console.log(`  ❌ ${message}`);
  }
}

console.log('\n📦 QRCode Module');

assert(typeof QRCode === 'object', 'exports an object');
assert(typeof QRCode.toCanvas === 'function', 'has toCanvas method');
assert(typeof QRCode.toDataURL === 'function', 'has toDataURL method');
assert(typeof QRCode.generate === 'function', 'has generate method');
assert(QRCode.version === '1.0.0', 'has correct version');

console.log('\n🔲 QR Code Generation');

// Test simple text
const simple = QRCode.generate('Hello');
assert(simple.matrix && Array.isArray(simple.matrix), 'generates matrix for simple text');
assert(simple.size === 21, 'version 1 has size 21');
assert(simple.version === 1, 'uses version 1 for short text');

// Test URL
const url = QRCode.generate('https://example.com');
assert(url.matrix && Array.isArray(url.matrix), 'generates matrix for URL');
assert(url.size >= 21, 'has valid size for URL');

// Test long text (Lightning invoice simulation)
const longText = 'lnbc' + '1'.repeat(300) + 'abc123';
const long = QRCode.generate(longText);
assert(long.matrix && Array.isArray(long.matrix), 'generates matrix for 300+ char text');
assert(long.version >= 10, 'uses higher version for long text');
console.log(`  📏 Long text (${longText.length} chars) → version ${long.version}, size ${long.size}x${long.size}`);

// Test actual BOLT11 invoice format
const bolt11 = 'lnbc210n1pnk9tj2pp5qrglk0hf0dwpn7wy4y0zr6zrq9yd3zy9j2x5c6k3n8x7v9h2qqdqqcqzzsxqyz5vqsp5k9ng8ah3yg06s2c4s5xfm5fss8g6s8kqj2c5x7g9n3k8s5f6m3q9qxpqysgqvz6x5dh3w9q7j4s5xfm5f6s8g6s8kqj2c5x7g9n3k8s5f6m3q9h2qqcqzpgrzjqtypret43kcajp6s8x5wnj9qspr7k5qt';
const invoice = QRCode.generate(bolt11);
assert(invoice.matrix && Array.isArray(invoice.matrix), 'generates matrix for BOLT11 invoice');
console.log(`  ⚡ BOLT11 invoice (${bolt11.length} chars) → version ${invoice.version}, size ${invoice.size}x${invoice.size}`);

console.log('\n🎨 Matrix Validity');

// Check matrix structure
const test = QRCode.generate('Test123');
assert(test.matrix.length === test.size, 'matrix height matches size');
assert(test.matrix[0].length === test.size, 'matrix width matches size');

// Check all values are 0 or 1
let allBinary = true;
for (const row of test.matrix) {
  for (const cell of row) {
    if (cell !== 0 && cell !== 1) {
      allBinary = false;
      break;
    }
  }
}
assert(allBinary, 'all matrix values are 0 or 1');

// Check finder patterns (should be in corners)
assert(test.matrix[0][0] === 1, 'top-left finder pattern starts with 1');
assert(test.matrix[0][6] === 1, 'top-left finder pattern ends with 1');
assert(test.matrix[6][0] === 1, 'top-left finder pattern bottom row');
assert(test.matrix[0][test.size - 1] === 1, 'top-right finder pattern');
assert(test.matrix[test.size - 1][0] === 1, 'bottom-left finder pattern');

console.log('\n📐 Canvas Mock Test');

// Mock canvas for Node.js testing
const mockCanvas = {
  width: 0,
  height: 0,
  getContext: function() {
    return {
      fillStyle: '',
      fillRect: function() {}
    };
  }
};

QRCode.toCanvas(mockCanvas, 'Test', { width: 200, margin: 4 }, (err, canvas) => {
  assert(!err, 'toCanvas completes without error');
  assert(canvas.width > 0, 'sets canvas width');
  assert(canvas.height > 0, 'sets canvas height');
  assert(canvas.width === canvas.height, 'canvas is square');
});

// Test with options
QRCode.toCanvas(mockCanvas, 'Options test', {
  width: 300,
  margin: 8,
  color: { dark: '#000', light: '#fff' }
});
assert(mockCanvas.width > 0, 'works with color options');

console.log('\n🚫 Error Cases');

try {
  // Very long text that exceeds QR capacity
  const tooLong = 'x'.repeat(3000);
  QRCode.generate(tooLong);
  assert(false, 'should throw for text exceeding capacity');
} catch (err) {
  assert(err.message.includes('too long'), 'throws for text exceeding capacity');
}

console.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━`);
console.log(`Results: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
