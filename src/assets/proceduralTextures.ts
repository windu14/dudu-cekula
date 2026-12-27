import * as THREE from 'three';

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function configureTexture(
  canvas: HTMLCanvasElement,
  options: {
    srgb?: boolean;
    repeatX?: number;
    repeatY?: number;
    anisotropy?: number;
    wrap?: THREE.Wrapping;
  } = {},
): THREE.CanvasTexture {
  const {
    srgb = true,
    repeatX = 1,
    repeatY = 1,
    anisotropy = 8,
    wrap = THREE.RepeatWrapping,
  } = options;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = wrap;
  texture.wrapT = wrap;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

function createCanvas(
  width: number,
  height = width,
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context unavailable for procedural textures');
  }
  return [canvas, ctx];
}

function generateSidewalkTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const rand = createSeededRandom(2026);
  const [canvas, ctx] = createCanvas(size);

  // Warm comic cream cobblestone runway
  ctx.fillStyle = '#f5dfb3';
  ctx.fillRect(0, 0, size, size);

  const rows = 4;
  const cols = 4;
  const tileW = size / cols;
  const tileH = size / rows;
  const colors = ['#f9e5bc', '#f2d39b', '#faeac7', '#eed098'];

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : tileW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * tileW + offset + 5;
      const y = r * tileH + 5;
      const w = tileW - 10;
      const h = tileH - 10;
      ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
      ctx.strokeStyle = '#38302d';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 14);
      ctx.fill();
      ctx.stroke();

      // Subtle comic highlight stroke
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x + 12, y + 10);
      ctx.lineTo(x + w - 16, y + 10);
      ctx.stroke();
    }
  }

  return configureTexture(canvas, {
    srgb: true,
    repeatX: 7,
    repeatY: 1,
    anisotropy,
  });
}

function generateCartoonGrassTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const rand = createSeededRandom(4109);
  const [canvas, ctx] = createCanvas(size);

  ctx.fillStyle = '#56cf52';
  ctx.fillRect(0, 0, size, size);

  // Stylized graphic stripes
  ctx.fillStyle = '#68de5c';
  ctx.fillRect(0, 0, size / 2, size);

  // Crisp comic grass V-tufts
  ctx.strokeStyle = '#2d8f38';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 65; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.beginPath();
    ctx.moveTo(x - 7, y - 6);
    ctx.lineTo(x, y + 4);
    ctx.lineTo(x + 7, y - 7);
    ctx.stroke();
  }

  return configureTexture(canvas, {
    srgb: true,
    repeatX: 10,
    repeatY: 6,
    anisotropy,
  });
}

function generateAwningStripeTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = createCanvas(size);

  const stripes = 4;
  const w = size / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#ff5447' : '#fff9ec';
    ctx.fillRect(i * w, 0, w, size);
    ctx.fillStyle = '#1e1e29';
    ctx.fillRect(i * w, 0, 4, size);
  }

  return configureTexture(canvas, {
    srgb: true,
    repeatX: 2,
    repeatY: 1,
    anisotropy,
  });
}

function generateHazardStripeTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = createCanvas(size);

  ctx.fillStyle = '#ffd633';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#20222b';
  for (let i = -size; i < size * 2; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 30, 0);
    ctx.lineTo(i - 90, size);
    ctx.lineTo(i - 120, size);
    ctx.closePath();
    ctx.fill();
  }

  return configureTexture(canvas, {
    srgb: true,
    repeatX: 2,
    repeatY: 1,
    anisotropy,
  });
}

function generateCanLabelTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 256);

  // Bright comic coral-red label band with cream middle
  ctx.fillStyle = '#ff5740';
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = '#fff6dc';
  ctx.fillRect(0, 44, 512, 168);

  // Crisp ink border lines
  ctx.fillStyle = '#181822';
  ctx.fillRect(0, 42, 512, 8);
  ctx.fillRect(0, 206, 512, 8);

  // Cute stylized cartoon sardine / soup badge repeated twice around the can
  for (const cx of [128, 384]) {
    ctx.fillStyle = '#ffd83d';
    ctx.strokeStyle = '#181822';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, 128, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cute cartoon fish icon inside badge
    ctx.fillStyle = '#38a6ff';
    ctx.beginPath();
    ctx.ellipse(cx - 4, 128, 30, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx + 22, 128);
    ctx.lineTo(cx + 42, 110);
    ctx.lineTo(cx + 42, 146);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 16, 124, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#181822';
    ctx.beginPath();
    ctx.arc(cx - 17, 124, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  return configureTexture(canvas, { srgb: true, anisotropy });
}

function generateBookCoverTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);

  // Crisp royal-blue cartoon book cover with gold star emblem
  ctx.fillStyle = '#2d7ff9';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#181822';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 236, 236);

  // Spine stripe
  ctx.fillStyle = '#1b56b8';
  ctx.fillRect(10, 10, 36, 236);
  ctx.fillStyle = '#181822';
  ctx.fillRect(44, 10, 6, 236);

  // Golden comic banner & star
  ctx.fillStyle = '#ffe047';
  ctx.strokeStyle = '#181822';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(74, 46, 144, 42, 10);
  ctx.fill();
  ctx.stroke();

  // Star in center
  ctx.beginPath();
  const cx = 146;
  const cy = 158;
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 44 : 20;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  return configureTexture(canvas, { srgb: true, anisotropy });
}

function generateFruitSkinTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#ff3d36');
  grad.addColorStop(0.65, '#ff5c38');
  grad.addColorStop(1, '#ff9d3b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Crisp anime highlight dot
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.beginPath();
  ctx.ellipse(78, 86, 22, 34, -0.3, 0, Math.PI * 2);
  ctx.fill();

  return configureTexture(canvas, { srgb: true, anisotropy });
}

function generateIronTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);

  ctx.fillStyle = '#5e6b7a';
  ctx.fillRect(0, 0, 256, 256);

  // Bold cel-shaded steel sheen stripes
  ctx.fillStyle = '#7e8fa3';
  ctx.beginPath();
  ctx.moveTo(30, 0);
  ctx.lineTo(95, 0);
  ctx.lineTo(45, 256);
  ctx.lineTo(-20, 256);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#9bb0c7';
  ctx.beginPath();
  ctx.moveTo(110, 0);
  ctx.lineTo(132, 0);
  ctx.lineTo(82, 256);
  ctx.lineTo(60, 256);
  ctx.closePath();
  ctx.fill();

  // Comic steel rivets
  ctx.fillStyle = '#333b45';
  ctx.strokeStyle = '#181822';
  ctx.lineWidth = 4;
  for (const x of [36, 220]) {
    for (const y of [42, 128, 214]) {
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  return configureTexture(canvas, { srgb: true, anisotropy });
}

export function generateDitaShirtGraphicTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 512);

  // Crisp graphic streetwear tee front print
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 512, 512);

  // Vibrant teal & coral diagonal comic stripes
  ctx.fillStyle = '#2ad1c9';
  ctx.fillRect(0, 356, 512, 52);
  ctx.fillStyle = '#ff5447';
  ctx.fillRect(0, 408, 512, 34);
  ctx.fillStyle = '#181822';
  ctx.fillRect(0, 352, 512, 8);
  ctx.fillRect(0, 404, 512, 8);
  ctx.fillRect(0, 440, 512, 8);

  // Center badge emblem
  ctx.fillStyle = '#ffe14d';
  ctx.strokeStyle = '#181822';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.roundRect(72, 118, 368, 174, 32);
  ctx.fill();
  ctx.stroke();

  // Bold "DITA" comic lettering
  ctx.font = '900 104px Fredoka, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#181822';
  ctx.strokeText('DITA', 256, 194);
  ctx.fillStyle = '#ff5447';
  ctx.fillText('DITA', 256, 194);

  ctx.font = '800 30px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#181822';
  ctx.fillText('MARKET EDITION ★', 256, 258);

  return configureTexture(canvas, {
    srgb: true,
    anisotropy: 8,
    wrap: THREE.ClampToEdgeWrapping,
  });
}

function generateContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const [canvas, ctx] = createCanvas(size);

  // Crisp cel-shaded oval ground shadow
  ctx.fillStyle = 'rgba(24, 34, 52, 0.38)';
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.42, 0, Math.PI * 2);
  ctx.fill();

  return configureTexture(canvas, {
    srgb: true,
    anisotropy: 1,
    wrap: THREE.ClampToEdgeWrapping,
  });
}

export interface OrchardTextureSet {
  sidewalkMap: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  awningMap: THREE.CanvasTexture;
  hazardStripeMap: THREE.CanvasTexture;
  canLabelMap: THREE.CanvasTexture;
  bookCoverMap: THREE.CanvasTexture;
  fruitSkinMap: THREE.CanvasTexture;
  ironMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createOrchardTextureSet(maxAnisotropy = 8): OrchardTextureSet {
  const anisotropy = Math.max(1, Math.min(maxAnisotropy, 16));
  const sidewalkMap = generateSidewalkTexture(anisotropy);
  const grassMap = generateCartoonGrassTexture(anisotropy);
  const awningMap = generateAwningStripeTexture(anisotropy);
  const hazardStripeMap = generateHazardStripeTexture(anisotropy);
  const canLabelMap = generateCanLabelTexture(anisotropy);
  const bookCoverMap = generateBookCoverTexture(anisotropy);
  const fruitSkinMap = generateFruitSkinTexture(anisotropy);
  const ironMap = generateIronTexture(anisotropy);
  const contactShadowMap = generateContactShadowTexture();

  const all = [
    sidewalkMap,
    grassMap,
    awningMap,
    hazardStripeMap,
    canLabelMap,
    bookCoverMap,
    fruitSkinMap,
    ironMap,
    contactShadowMap,
  ];

  return {
    sidewalkMap,
    grassMap,
    awningMap,
    hazardStripeMap,
    canLabelMap,
    bookCoverMap,
    fruitSkinMap,
    ironMap,
    contactShadowMap,
    dispose: () => {
      for (const tex of all) {
        tex.dispose();
      }
    },
  };
}
