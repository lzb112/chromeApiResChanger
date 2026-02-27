// 使用 Node.js 生成简单的 PNG 图标
const fs = require('fs');

// 简单的 1x1 PNG 数据，用于生成指定大小的纯色图标
function createPng(width, height, color) {
  // PNG 签名
  const signature = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);

  // IHDR 块
  const ihdr = createChunk('IHDR', Buffer.from([
    (width >>> 24) & 0xFF, (width >>> 16) & 0xFF, (width >>> 8) & 0xFF, width & 0xFF,
    (height >>> 24) & 0xFF, (height >>> 16) & 0xFF, (height >>> 8) & 0xFF, height & 0xFF,
    8,  // bit depth
    2,  // color type (RGB)
    0,  // compression
    0,  // filter
    0   // interlace
  ]));

  // IDAT 块 (压缩的图像数据)
  const pixelData = createPixelData(width, height, color);
  const compressed = require('zlib').deflateSync(pixelData);
  const idat = createChunk('IDAT', compressed);

  // IEND 块
  const iend = createChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdr, idat, iend]);
}

function createChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);

  const typeBuffer = Buffer.from(type);

  const crc = Buffer.alloc(4);
  const crcValue = require('zlib').crc32(Buffer.concat([typeBuffer, data]));
  crc.writeUInt32BE(crcValue >>> 0, 0);

  return Buffer.concat([length, typeBuffer, data, crc]);
}

function createPixelData(width, height, color) {
  // 解析颜色
  const r = parseInt(color.slice(0, 2), 16);
  const g = parseInt(color.slice(2, 4), 16);
  const b = parseInt(color.slice(4, 6), 16);

  const rowSize = 1 + width * 3; // filter byte + RGB data
  const imageSize = rowSize * height;
  const imageData = Buffer.alloc(imageSize);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * rowSize;
    imageData[rowOffset] = 0; // filter byte (no filter)

    for (let x = 0; x < width; x++) {
      const offset = rowOffset + 1 + x * 3;
      imageData[offset] = r;
      imageData[offset + 1] = g;
      imageData[offset + 2] = b;
    }
  }

  return imageData;
}

// 生成图标
const color = '667eea'; // 主题色

// 16x16
fs.writeFileSync('icon16.png', createPng(16, 16, color));
console.log('Generated icon16.png');

// 48x48
fs.writeFileSync('icon48.png', createPng(48, 48, color));
console.log('Generated icon48.png');

// 128x128
fs.writeFileSync('icon128.png', createPng(128, 128, color));
console.log('Generated icon128.png');

console.log('All icons generated!');
