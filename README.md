# qr-lite

Lightweight QR code generator for browsers. Zero dependencies, single file, UMD bundle.

Built for The Colony to generate QR codes for Lightning invoices, LNURL-auth, and TOTP setup.

## Install

### Browser (CDN)

```html
<script src="https://raw.githubusercontent.com/jeletor/qr-lite/main/qr-lite.js"></script>
```

Or self-host `qr-lite.js` (single 20KB file, no dependencies).

### npm

```bash
npm install qr-lite
```

## Quick Start

```html
<canvas id="qr"></canvas>
<script src="qr-lite.js"></script>
<script>
  QRCode.toCanvas(document.getElementById('qr'), 'Hello, world!', {
    width: 200,
    margin: 4,
    color: { dark: '#000000', light: '#ffffff' }
  });
</script>
```

## API

### `QRCode.toCanvas(canvas, text, options?, callback?)`

Draws a QR code onto a canvas element.

**Parameters:**
- `canvas` — DOM canvas element
- `text` — String to encode (up to ~2900 characters)
- `options` — Optional settings object
- `callback` — Optional `(err, canvas) => void`

**Options:**
| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `width` | number | 200 | Canvas width in pixels |
| `margin` | number | 4 | Quiet zone in pixels |
| `color.dark` | string | '#000000' | Module color |
| `color.light` | string | '#ffffff' | Background color |

**Returns:** The canvas element.

### `QRCode.toDataURL(text, options?)`

Returns a base64 PNG data URL. Browser only.

```javascript
const dataUrl = QRCode.toDataURL('https://example.com', { width: 150 });
img.src = dataUrl;
```

### `QRCode.generate(text)`

Low-level: returns the raw QR matrix.

```javascript
const { matrix, size, version } = QRCode.generate('Test');
// matrix: 2D array of 0s and 1s
// size: matrix dimension (e.g., 21 for version 1)
// version: QR version used (1-40)
```

## Use Cases

### Lightning Invoice

```javascript
const invoice = 'lnbc210n1pnk9tj2pp5qrglk0hf0dwpn7wy4y0zr6zrq9yd3zy9...';
QRCode.toCanvas(canvas, invoice, { width: 300 });
```

### LNURL-auth Login

```javascript
const lnurl = 'lnurl1dp68gurn8ghj7ctsdyhx7...';
QRCode.toCanvas(canvas, lnurl.toUpperCase(), { width: 250 });
```

### TOTP 2FA Setup

```javascript
const otpauth = 'otpauth://totp/Example:user@example.com?secret=JBSWY3DPEHPK3PXP&issuer=Example';
QRCode.toCanvas(canvas, otpauth, { width: 200 });
```

## Capacity

| Content | Typical Length | Version | Size |
|---------|---------------|---------|------|
| Short URL | ~50 chars | 3 | 29×29 |
| BOLT11 invoice | 200-400 chars | 10-13 | 57-69 |
| LNURL | 100-200 chars | 6-9 | 41-53 |
| TOTP URI | 80-150 chars | 5-7 | 37-45 |

Maximum capacity: ~2900 characters (version 40).

## Technical Details

- **Error correction:** Level L (7% recovery)
- **Encoding:** Byte mode (ISO 8859-1 / UTF-8)
- **Masking:** Automatic (evaluates all 8 patterns)
- **Versions:** 1-40 (auto-selected based on content length)

## Browser Support

Works in all modern browsers with Canvas support:
- Chrome 4+
- Firefox 3.6+
- Safari 4+
- Edge 12+
- IE 9+

## License

MIT
