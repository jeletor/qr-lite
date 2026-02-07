/**
 * qr-lite v1.0.0
 * Lightweight QR code generator for browsers. Zero dependencies.
 * MIT License - https://github.com/jeletor/qr-lite
 */
(function(root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.QRCode = factory();
  }
}(typeof self !== 'undefined' ? self : this, function() {
  'use strict';

  // ─── Reed-Solomon Error Correction ───
  
  const GF256 = {
    exp: new Uint8Array(512),
    log: new Uint8Array(256)
  };
  
  // Initialize Galois Field tables
  (function() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF256.exp[i] = x;
      GF256.log[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d; // primitive polynomial
    }
    for (let i = 255; i < 512; i++) {
      GF256.exp[i] = GF256.exp[i - 255];
    }
  })();
  
  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF256.exp[GF256.log[a] + GF256.log[b]];
  }
  
  function rsGenPoly(n) {
    let poly = new Uint8Array([1]);
    for (let i = 0; i < n; i++) {
      const newPoly = new Uint8Array(poly.length + 1);
      const factor = GF256.exp[i];
      for (let j = 0; j < poly.length; j++) {
        newPoly[j] ^= poly[j];
        newPoly[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = newPoly;
    }
    return poly;
  }
  
  function rsEncode(data, ecLen) {
    const gen = rsGenPoly(ecLen);
    const msg = new Uint8Array(data.length + ecLen);
    msg.set(data);
    
    for (let i = 0; i < data.length; i++) {
      const coef = msg[i];
      if (coef !== 0) {
        for (let j = 0; j < gen.length; j++) {
          msg[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    
    return msg.slice(data.length);
  }

  // ─── QR Code Constants ───
  
  // Error correction levels: L=1, M=0, Q=3, H=2
  const EC_LEVELS = { L: 1, M: 0, Q: 3, H: 2 };
  
  // Version info: [total codewords, EC codewords per block, num blocks group 1, data cw group 1, num blocks group 2, data cw group 2]
  const VERSION_INFO = [
    null, // versions are 1-indexed
    [26, 7, 1, 19, 0, 0],    // v1
    [44, 10, 1, 34, 0, 0],   // v2
    [70, 15, 1, 55, 0, 0],   // v3
    [100, 20, 1, 80, 0, 0],  // v4
    [134, 26, 1, 108, 0, 0], // v5
    [172, 18, 2, 68, 0, 0],  // v6
    [196, 20, 2, 78, 0, 0],  // v7
    [242, 24, 2, 97, 0, 0],  // v8
    [292, 30, 2, 116, 0, 0], // v9
    [346, 18, 2, 68, 2, 69], // v10
    [404, 20, 4, 81, 0, 0],  // v11
    [466, 24, 2, 92, 2, 93], // v12
    [532, 26, 4, 107, 0, 0], // v13
    [581, 30, 3, 115, 1, 116], // v14
    [655, 22, 5, 87, 1, 88],   // v15
    [733, 24, 5, 98, 1, 99],   // v16
    [815, 28, 1, 107, 5, 108], // v17
    [901, 30, 5, 120, 1, 121], // v18
    [991, 28, 3, 113, 4, 114], // v19
    [1085, 28, 3, 107, 5, 108], // v20
    [1156, 28, 4, 116, 4, 117], // v21
    [1258, 28, 2, 111, 7, 112], // v22
    [1364, 30, 4, 121, 5, 122], // v23
    [1474, 30, 6, 117, 4, 118], // v24
    [1588, 26, 8, 106, 4, 107], // v25
    [1706, 28, 10, 114, 2, 115], // v26
    [1828, 30, 8, 122, 4, 123], // v27
    [1921, 30, 3, 117, 10, 118], // v28
    [2051, 30, 7, 116, 7, 117], // v29
    [2185, 30, 5, 115, 10, 116], // v30
    [2323, 30, 13, 115, 3, 116], // v31
    [2465, 30, 17, 115, 0, 0],   // v32
    [2611, 30, 17, 115, 1, 116], // v33
    [2761, 30, 13, 115, 6, 116], // v34
    [2876, 30, 12, 121, 7, 122], // v35
    [3034, 30, 6, 121, 14, 122], // v36
    [3196, 30, 17, 122, 4, 123], // v37
    [3362, 30, 4, 122, 18, 123], // v38
    [3532, 30, 20, 117, 4, 118], // v39
    [3706, 30, 19, 118, 6, 119]  // v40
  ];
  
  // Capacity in bytes for each version (byte mode, L error correction)
  const CAPACITY = [
    0, 17, 32, 53, 78, 106, 134, 154, 192, 230, 271, 321, 367, 425, 458, 520,
    586, 644, 718, 792, 858, 929, 1003, 1091, 1171, 1273, 1367, 1465, 1528,
    1628, 1732, 1840, 1952, 2068, 2188, 2303, 2431, 2563, 2699, 2809, 2953
  ];
  
  // Alignment pattern positions for each version
  const ALIGNMENT = [
    null,
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46],
    [6, 28, 50],
    [6, 30, 54],
    [6, 32, 58],
    [6, 34, 62],
    [6, 26, 46, 66],
    [6, 26, 48, 70],
    [6, 26, 50, 74],
    [6, 30, 54, 78],
    [6, 30, 56, 82],
    [6, 30, 58, 86],
    [6, 34, 62, 90],
    [6, 28, 50, 72, 94],
    [6, 26, 50, 74, 98],
    [6, 30, 54, 78, 102],
    [6, 28, 54, 80, 106],
    [6, 32, 58, 84, 110],
    [6, 30, 58, 86, 114],
    [6, 34, 62, 90, 118],
    [6, 26, 50, 74, 98, 122],
    [6, 30, 54, 78, 102, 126],
    [6, 26, 52, 78, 104, 130],
    [6, 30, 56, 82, 108, 134],
    [6, 34, 60, 86, 112, 138],
    [6, 30, 58, 86, 114, 142],
    [6, 34, 62, 90, 118, 146],
    [6, 30, 54, 78, 102, 126, 150],
    [6, 24, 50, 76, 102, 128, 154],
    [6, 28, 54, 80, 106, 132, 158],
    [6, 32, 58, 84, 110, 136, 162],
    [6, 26, 54, 82, 110, 138, 166],
    [6, 30, 58, 86, 114, 142, 170]
  ];

  // ─── Encoding ───
  
  function getVersion(len) {
    for (let v = 1; v <= 40; v++) {
      if (len <= CAPACITY[v]) return v;
    }
    throw new Error('Data too long for QR code');
  }
  
  function encodeData(text, version) {
    const bytes = [];
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      if (code < 128) {
        bytes.push(code);
      } else if (code < 2048) {
        bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
      } else if (code < 65536) {
        bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
      } else {
        bytes.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 0x3f), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
      }
    }
    
    const info = VERSION_INFO[version];
    const totalCW = info[0];
    const ecCW = info[1];
    const blocks1 = info[2];
    const dataCW1 = info[3];
    const blocks2 = info[4];
    const dataCW2 = info[5];
    const totalBlocks = blocks1 + blocks2;
    const dataCW = blocks1 * dataCW1 + blocks2 * dataCW2;
    
    // Character count indicator length
    const ccLen = version < 10 ? 8 : 16;
    
    // Build bit stream: mode (4 bits) + count + data + terminator
    let bits = '';
    bits += '0100'; // byte mode
    bits += bytes.length.toString(2).padStart(ccLen, '0');
    for (const b of bytes) {
      bits += b.toString(2).padStart(8, '0');
    }
    
    // Add terminator (up to 4 zeros)
    const termLen = Math.min(4, dataCW * 8 - bits.length);
    bits += '0'.repeat(termLen);
    
    // Pad to byte boundary
    if (bits.length % 8 !== 0) {
      bits += '0'.repeat(8 - (bits.length % 8));
    }
    
    // Convert to bytes
    const dataBytes = [];
    for (let i = 0; i < bits.length; i += 8) {
      dataBytes.push(parseInt(bits.slice(i, i + 8), 2));
    }
    
    // Pad with alternating 236, 17
    let pad = 0xec;
    while (dataBytes.length < dataCW) {
      dataBytes.push(pad);
      pad = pad === 0xec ? 0x11 : 0xec;
    }
    
    // Split into blocks and add error correction
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    
    for (let i = 0; i < blocks1; i++) {
      const block = dataBytes.slice(offset, offset + dataCW1);
      dataBlocks.push(block);
      ecBlocks.push(rsEncode(new Uint8Array(block), ecCW));
      offset += dataCW1;
    }
    for (let i = 0; i < blocks2; i++) {
      const block = dataBytes.slice(offset, offset + dataCW2);
      dataBlocks.push(block);
      ecBlocks.push(rsEncode(new Uint8Array(block), ecCW));
      offset += dataCW2;
    }
    
    // Interleave data blocks
    const result = [];
    const maxDataLen = Math.max(dataCW1, dataCW2);
    for (let i = 0; i < maxDataLen; i++) {
      for (let j = 0; j < totalBlocks; j++) {
        if (i < dataBlocks[j].length) {
          result.push(dataBlocks[j][i]);
        }
      }
    }
    
    // Interleave EC blocks
    for (let i = 0; i < ecCW; i++) {
      for (let j = 0; j < totalBlocks; j++) {
        result.push(ecBlocks[j][i]);
      }
    }
    
    return result;
  }

  // ─── Matrix Construction ───
  
  function createMatrix(version) {
    const size = version * 4 + 17;
    const matrix = [];
    const reserved = [];
    for (let i = 0; i < size; i++) {
      matrix.push(new Array(size).fill(null));
      reserved.push(new Array(size).fill(false));
    }
    return { matrix, reserved, size };
  }
  
  function addFinderPattern(m, x, y) {
    const { matrix, reserved, size } = m;
    for (let dy = -1; dy <= 7; dy++) {
      for (let dx = -1; dx <= 7; dx++) {
        const px = x + dx;
        const py = y + dy;
        if (px < 0 || py < 0 || px >= size || py >= size) continue;
        
        let value;
        if (dx === -1 || dx === 7 || dy === -1 || dy === 7) {
          value = 0; // separator
        } else if (dx === 0 || dx === 6 || dy === 0 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4)) {
          value = 1;
        } else {
          value = 0;
        }
        
        matrix[py][px] = value;
        reserved[py][px] = true;
      }
    }
  }
  
  function addAlignmentPattern(m, x, y) {
    const { matrix, reserved } = m;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const value = (Math.abs(dx) === 2 || Math.abs(dy) === 2 || (dx === 0 && dy === 0)) ? 1 : 0;
        matrix[y + dy][x + dx] = value;
        reserved[y + dy][x + dx] = true;
      }
    }
  }
  
  function addTimingPatterns(m) {
    const { matrix, reserved, size } = m;
    for (let i = 8; i < size - 8; i++) {
      const value = (i % 2 === 0) ? 1 : 0;
      if (!reserved[6][i]) {
        matrix[6][i] = value;
        reserved[6][i] = true;
      }
      if (!reserved[i][6]) {
        matrix[i][6] = value;
        reserved[i][6] = true;
      }
    }
  }
  
  function reserveFormatInfo(m) {
    const { matrix, reserved, size } = m;
    // Around top-left finder
    for (let i = 0; i < 9; i++) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
    // Position (8, 7) is always 0 (between format info sections)
    matrix[8][7] = 0;
    // Position (7, 8) is always 0 
    matrix[7][8] = 0;
    // Around top-right finder
    for (let i = 0; i < 8; i++) {
      reserved[8][size - 1 - i] = true;
    }
    // Around bottom-left finder
    for (let i = 0; i < 7; i++) {
      reserved[size - 1 - i][8] = true;
    }
    // Dark module
    m.matrix[size - 8][8] = 1;
    reserved[size - 8][8] = true;
  }
  
  function addVersionInfo(m, version) {
    if (version < 7) return;
    
    const { matrix, reserved, size } = m;
    
    // Version info bits (18 bits, BCH encoded)
    const VERSION_BITS = [
      null, null, null, null, null, null, null,
      0x07c94, 0x085bc, 0x09a99, 0x0a4d3, 0x0bbf6, 0x0c762, 0x0d847, 0x0e60d,
      0x0f928, 0x10b78, 0x1145d, 0x12a17, 0x13532, 0x149a6, 0x15683, 0x168c9,
      0x177ec, 0x18ec4, 0x191e1, 0x1afab, 0x1b08e, 0x1cc1a, 0x1d33f, 0x1ed75,
      0x1f250, 0x209d5, 0x216f0, 0x228ba, 0x2379f, 0x24b0b, 0x2542e, 0x26a64,
      0x27541, 0x28c69
    ];
    
    const bits = VERSION_BITS[version];
    
    // Bottom-left and top-right
    for (let i = 0; i < 18; i++) {
      const bit = (bits >> i) & 1;
      const row = Math.floor(i / 3);
      const col = i % 3;
      
      // Bottom-left
      matrix[size - 11 + col][row] = bit;
      reserved[size - 11 + col][row] = true;
      
      // Top-right
      matrix[row][size - 11 + col] = bit;
      reserved[row][size - 11 + col] = true;
    }
  }
  
  function placeData(m, data) {
    const { matrix, reserved, size } = m;
    
    let bitIndex = 0;
    const bits = [];
    for (const byte of data) {
      for (let i = 7; i >= 0; i--) {
        bits.push((byte >> i) & 1);
      }
    }
    
    let up = true;
    for (let col = size - 1; col >= 0; col -= 2) {
      if (col === 6) col--; // Skip timing column
      
      for (let row = 0; row < size; row++) {
        const actualRow = up ? size - 1 - row : row;
        
        for (let c = 0; c < 2; c++) {
          const actualCol = col - c;
          if (!reserved[actualRow][actualCol]) {
            matrix[actualRow][actualCol] = bitIndex < bits.length ? bits[bitIndex++] : 0;
          }
        }
      }
      
      up = !up;
    }
  }
  
  function applyMask(m, pattern) {
    const { matrix, reserved, size } = m;
    
    const maskFn = [
      (r, c) => (r + c) % 2 === 0,
      (r, c) => r % 2 === 0,
      (r, c) => c % 3 === 0,
      (r, c) => (r + c) % 3 === 0,
      (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
      (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
      (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
      (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
    ][pattern];
    
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        if (!reserved[row][col] && maskFn(row, col)) {
          matrix[row][col] ^= 1;
        }
      }
    }
  }
  
  function addFormatInfo(m, mask) {
    const { matrix, size } = m;
    
    // Format info bits for error correction level L (01) and mask pattern
    // BCH(15,5) encoded
    const FORMAT_BITS = [
      0x77c4, 0x72f3, 0x7daa, 0x789d, 0x662f, 0x6318, 0x6c41, 0x6976,
      0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0
    ];
    
    const bits = FORMAT_BITS[mask]; // L level (01) is bits 3-4
    
    // Place format bits
    for (let i = 0; i < 15; i++) {
      const bit = (bits >> i) & 1;
      
      // Around top-left
      if (i < 6) {
        matrix[i][8] = bit;
      } else if (i < 8) {
        matrix[i + 1][8] = bit;
      } else {
        matrix[8][14 - i] = bit;
      }
      
      // Around other finders
      if (i < 8) {
        matrix[8][size - 1 - i] = bit;
      } else {
        matrix[size - 15 + i][8] = bit;
      }
    }
  }
  
  function evaluatePenalty(matrix, size) {
    let penalty = 0;
    
    // Rule 1: consecutive same-color modules in row/column
    for (let row = 0; row < size; row++) {
      let count = 1;
      for (let col = 1; col < size; col++) {
        if (matrix[row][col] === matrix[row][col - 1]) {
          count++;
        } else {
          if (count >= 5) penalty += 3 + (count - 5);
          count = 1;
        }
      }
      if (count >= 5) penalty += 3 + (count - 5);
    }
    
    for (let col = 0; col < size; col++) {
      let count = 1;
      for (let row = 1; row < size; row++) {
        if (matrix[row][col] === matrix[row - 1][col]) {
          count++;
        } else {
          if (count >= 5) penalty += 3 + (count - 5);
          count = 1;
        }
      }
      if (count >= 5) penalty += 3 + (count - 5);
    }
    
    // Rule 2: 2x2 blocks of same color
    for (let row = 0; row < size - 1; row++) {
      for (let col = 0; col < size - 1; col++) {
        const color = matrix[row][col];
        if (matrix[row][col + 1] === color &&
            matrix[row + 1][col] === color &&
            matrix[row + 1][col + 1] === color) {
          penalty += 3;
        }
      }
    }
    
    // Rule 3: finder-like patterns
    const pattern1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
    const pattern2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    
    for (let row = 0; row < size; row++) {
      for (let col = 0; col <= size - 11; col++) {
        let match1 = true, match2 = true;
        for (let i = 0; i < 11; i++) {
          if (matrix[row][col + i] !== pattern1[i]) match1 = false;
          if (matrix[row][col + i] !== pattern2[i]) match2 = false;
        }
        if (match1 || match2) penalty += 40;
      }
    }
    
    for (let col = 0; col < size; col++) {
      for (let row = 0; row <= size - 11; row++) {
        let match1 = true, match2 = true;
        for (let i = 0; i < 11; i++) {
          if (matrix[row + i][col] !== pattern1[i]) match1 = false;
          if (matrix[row + i][col] !== pattern2[i]) match2 = false;
        }
        if (match1 || match2) penalty += 40;
      }
    }
    
    // Rule 4: proportion of dark modules
    let dark = 0;
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        if (matrix[row][col]) dark++;
      }
    }
    const percent = (dark * 100) / (size * size);
    const prev5 = Math.floor(percent / 5) * 5;
    const next5 = prev5 + 5;
    penalty += Math.min(Math.abs(prev5 - 50), Math.abs(next5 - 50)) * 2;
    
    return penalty;
  }

  // ─── Public API ───
  
  function generate(text) {
    const version = getVersion(text.length);
    const data = encodeData(text, version);
    const m = createMatrix(version);
    const size = m.size;
    
    // Add finder patterns
    addFinderPattern(m, 0, 0);
    addFinderPattern(m, size - 7, 0);
    addFinderPattern(m, 0, size - 7);
    
    // Add alignment patterns
    const positions = ALIGNMENT[version];
    for (const y of positions) {
      for (const x of positions) {
        // Skip if overlapping with finder patterns
        if ((x <= 8 && y <= 8) || (x <= 8 && y >= size - 9) || (x >= size - 9 && y <= 8)) continue;
        addAlignmentPattern(m, x, y);
      }
    }
    
    addTimingPatterns(m);
    reserveFormatInfo(m);
    addVersionInfo(m, version);
    placeData(m, data);
    
    // Try all mask patterns and pick the best one
    let bestMask = 0;
    let bestPenalty = Infinity;
    
    for (let mask = 0; mask < 8; mask++) {
      // Copy matrix
      const testMatrix = m.matrix.map(row => [...row]);
      const testM = { matrix: testMatrix, reserved: m.reserved, size };
      
      applyMask(testM, mask);
      addFormatInfo(testM, mask);
      
      const penalty = evaluatePenalty(testMatrix, size);
      if (penalty < bestPenalty) {
        bestPenalty = penalty;
        bestMask = mask;
      }
    }
    
    applyMask(m, bestMask);
    addFormatInfo(m, bestMask);
    
    return { matrix: m.matrix, size, version };
  }
  
  function toCanvas(canvas, text, options, callback) {
    if (typeof options === 'function') {
      callback = options;
      options = {};
    }
    options = options || {};
    
    try {
      const { matrix, size } = generate(text);
      
      const width = options.width || 200;
      const margin = options.margin !== undefined ? options.margin : 4;
      const darkColor = (options.color && options.color.dark) || '#000000';
      const lightColor = (options.color && options.color.light) || '#ffffff';
      
      const moduleSize = (width - margin * 2) / size;
      const canvasSize = Math.ceil(moduleSize * size + margin * 2);
      
      canvas.width = canvasSize;
      canvas.height = canvasSize;
      
      const ctx = canvas.getContext('2d');
      
      // Fill background
      ctx.fillStyle = lightColor;
      ctx.fillRect(0, 0, canvasSize, canvasSize);
      
      // Draw modules
      ctx.fillStyle = darkColor;
      for (let row = 0; row < size; row++) {
        for (let col = 0; col < size; col++) {
          if (matrix[row][col]) {
            ctx.fillRect(
              margin + col * moduleSize,
              margin + row * moduleSize,
              moduleSize,
              moduleSize
            );
          }
        }
      }
      
      if (callback) callback(null, canvas);
      return canvas;
    } catch (err) {
      if (callback) callback(err);
      else throw err;
    }
  }
  
  function toDataURL(text, options) {
    if (typeof document === 'undefined') {
      throw new Error('toDataURL requires a browser environment');
    }
    const canvas = document.createElement('canvas');
    toCanvas(canvas, text, options);
    return canvas.toDataURL('image/png');
  }
  
  return {
    toCanvas: toCanvas,
    toDataURL: toDataURL,
    generate: generate,
    version: '1.0.0'
  };
}));
