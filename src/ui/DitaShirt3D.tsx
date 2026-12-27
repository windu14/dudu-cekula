import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import {
  createInkOutlineMaterial,
  createToonMaterial,
} from '../assets/toonMaterials';
import { TopGarmentStyle } from '../game/wearables/wearableCatalog';

interface DitaShirt3DProps {
  style: TopGarmentStyle;
}

/**
 * Generates a crisp wrap-around cylindrical UV texture for the sculpted 3D showcase tee:
 *   Front chest centered at u = 0.25 (facing +Z), Back centered at u = 0.75 (facing -Z).
 */
function generateShowcaseTorsoTexture(style: TopGarmentStyle): THREE.CanvasTexture {
  const W = 1024;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable for showcase shirt texture');

  ctx.fillStyle = style.bodyColor;
  ctx.fillRect(0, 0, W, H);

  // Subtle cartoon seam lines along left & right sides (u = 0.0, 0.5, 1.0)
  ctx.fillStyle = 'rgba(24, 24, 34, 0.14)';
  ctx.fillRect(0, 0, 8, H);
  ctx.fillRect(W / 2 - 4, 0, 8, H);
  ctx.fillRect(W - 8, 0, 8, H);

  // Bottom hem stripe + coral accent band
  ctx.fillStyle = style.hemColor;
  ctx.fillRect(0, H - 68, W, 68);
  ctx.fillStyle = style.stripeColor;
  ctx.fillRect(0, H - 98, W, 28);
  ctx.fillStyle = '#181822';
  ctx.fillRect(0, H - 102, W, 6);
  ctx.fillRect(0, H - 70, W, 6);

  // Front Chest Graphic (u = 0.25 -> x = 256)
  const fcx = W * 0.25;
  ctx.fillStyle = '#ffe14d';
  ctx.strokeStyle = '#181822';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.roundRect(fcx - 148, 128, 296, 158, 28);
  ctx.fill();
  ctx.stroke();

  ctx.font = '900 88px Fredoka, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#181822';
  ctx.strokeText(style.graphicTitle, fcx, 194);
  ctx.fillStyle = style.stripeColor;
  ctx.fillText(style.graphicTitle, fcx, 194);

  ctx.font = '800 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#181822';
  ctx.fillText(style.graphicSubtitle, fcx, 254);

  // Back Sporty Print (u = 0.75 -> x = 768)
  const bcx = W * 0.75;
  ctx.fillStyle = style.stripeColor;
  ctx.fillRect(bcx - 135, 134, 270, 34);
  ctx.strokeStyle = '#181822';
  ctx.lineWidth = 7;
  ctx.strokeRect(bcx - 135, 134, 270, 34);

  ctx.font = '900 116px Fredoka, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#181822';
  ctx.strokeText(style.backNumber, bcx, 260);
  ctx.fillStyle = '#ffe14d';
  ctx.fillText(style.backNumber, bcx, 260);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds an anatomically contoured parametric 3D T-shirt torso shell
 * (elliptical chest/waist profile with natural shoulder slope, subtle fabric folds,
 * and open crew-neck scoop) for production-quality 3D showcase rendering.
 */
function buildSculptedTorsoGeometry(): THREE.BufferGeometry {
  const segU = 44;
  const segV = 28;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 = bottom hem, 1 = shoulder/collar top
    const baseY = THREE.MathUtils.lerp(-0.82, 0.74, v);

    // Realistic athletic-cartoon T-shirt silhouette: relaxed hem -> slightly tapered waist -> broad chest -> tapered neck
    let rx: number;
    let rz: number;
    if (v < 0.78) {
      const t = v / 0.78;
      rx = 0.62 - Math.sin(t * Math.PI) * 0.045 + t * 0.1;
      rz = 0.34 + Math.sin(t * Math.PI) * 0.055;
    } else {
      // Smoothly round shoulders inward toward collar opening
      const t = (v - 0.78) / 0.22;
      const smooth = t * t * (3 - 2 * t);
      rx = THREE.MathUtils.lerp(0.72, 0.29, smooth);
      rz = THREE.MathUtils.lerp(0.35, 0.23, smooth);
    }

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU; // 0.25 = +Z front, 0.75 = -Z back
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Subtle sculpted cotton drape folds near waist hem
      const foldAmp = (1 - v) * 0.016;
      const fold =
        Math.sin(theta * 5 + 0.4) * foldAmp +
        Math.cos(theta * 3 - 0.2) * foldAmp * 0.6;

      // Natural crew-neck front scoop dip
      const frontFactor = Math.max(0, sinT);
      const collarDip = v > 0.76 ? ((v - 0.76) / 0.24) * frontFactor * 0.12 : 0;

      // Slight ergonomic shoulder drop on sides
      const sideFactor = Math.abs(cosT);
      const shoulderSlope = v > 0.72 ? ((v - 0.72) / 0.28) * sideFactor * 0.08 : 0;

      const x = cosT * (rx + fold);
      const z = sinT * (rz + fold * 0.65);
      const y = baseY - collarDip - shoulderSlope;

      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = a + (segU + 1);
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a contoured short sleeve tube with smooth shoulder cap transition.
 */
function buildSculptedSleeveGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.24, 0.285, 0.64, 24, 8, true);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Oval arm cross-section + soft cuff flare at bottom (y < 0)
    const t = (y + 0.32) / 0.64; // 0 = cuff, 1 = shoulder
    const flare = (1 - t) * 0.025;
    pos.setXYZ(i, x * (1.06 + flare), y, z * (0.94 + flare));
  }
  geo.computeVertexNormals();
  return geo;
}

const ProductionShirtMesh: React.FC<{ style: TopGarmentStyle }> = ({
  style,
}) => {
  const rootRef = useRef<THREE.Group>(null);
  const starRingRef = useRef<THREE.Group>(null);

  const assets = useMemo(() => {
    const torsoTex = generateShowcaseTorsoTexture(style);
    const inkMat = createInkOutlineMaterial(0.028, '#181822');
    const inkThinMat = createInkOutlineMaterial(0.02, '#181822');

    const torsoGeo = buildSculptedTorsoGeometry();
    const sleeveGeo = buildSculptedSleeveGeometry();
    const shoulderCapGeo = new THREE.SphereGeometry(0.255, 18, 14);
    const cuffRingGeo = new THREE.TorusGeometry(0.285, 0.048, 10, 24);
    const collarGeo = new THREE.TorusGeometry(0.295, 0.064, 12, 28);
    const hemRingGeo = new THREE.TorusGeometry(0.56, 0.036, 10, 32);
    const innerHollowGeo = new THREE.CylinderGeometry(0.25, 0.56, 1.48, 22, 1, true);
    const sleeveInnerGeo = new THREE.CylinderGeometry(0.22, 0.26, 0.62, 18, 1, true);
    const pedestalGeo = new THREE.CylinderGeometry(1.18, 1.32, 0.16, 28);
    const pedestalTopGeo = new THREE.CylinderGeometry(1.06, 1.06, 0.05, 28);
    const starGeo = new THREE.OctahedronGeometry(0.095, 0);

    const torsoMat = createToonMaterial({
      color: '#ffffff',
      map: torsoTex,
      side: THREE.FrontSide,
    });
    const innerDarkMat = createToonMaterial({
      color: '#232638',
      side: THREE.BackSide,
    });
    const sleeveMat = createToonMaterial({
      color: style.sleeveColor,
      side: THREE.DoubleSide,
    });
    const collarMat = createToonMaterial({ color: style.collarColor });
    const cuffMat = createToonMaterial({ color: style.cuffColor });
    const hemMat = createToonMaterial({ color: style.hemColor });
    const starMat = createToonMaterial({ color: '#ffe14d' });
    const pedestalMat = createToonMaterial({ color: '#ff5447' });
    const pedestalTopMat = createToonMaterial({ color: '#fff7e0' });

    return {
      torsoTex,
      inkMat,
      inkThinMat,
      torsoGeo,
      sleeveGeo,
      shoulderCapGeo,
      cuffRingGeo,
      collarGeo,
      hemRingGeo,
      innerHollowGeo,
      sleeveInnerGeo,
      pedestalGeo,
      pedestalTopGeo,
      starGeo,
      torsoMat,
      innerDarkMat,
      sleeveMat,
      collarMat,
      cuffMat,
      hemMat,
      starMat,
      pedestalMat,
      pedestalTopMat,
    };
  }, [style]);

  useEffect(() => {
    return () => {
      Object.values(assets).forEach((r) => {
        if ('dispose' in r && typeof r.dispose === 'function') {
          r.dispose();
        }
      });
    };
  }, [assets]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    if (rootRef.current) {
      rootRef.current.position.y = Math.sin(t * 2.2) * 0.07 + 0.12;
    }
    if (starRingRef.current) {
      starRingRef.current.rotation.y += dt * 0.85;
    }
  });

  return (
    <group>
      <group ref={rootRef} position={[0, 0.12, 0]}>
        {/* Anatomically contoured draped torso + inner shadow cavity + ink outline */}
        <mesh geometry={assets.torsoGeo} material={assets.torsoMat} castShadow />
        <mesh geometry={assets.torsoGeo} material={assets.inkMat} />
        <mesh
          position={[0, -0.05, 0]}
          scale={[1.05, 1, 0.6]}
          geometry={assets.innerHollowGeo}
          material={assets.innerDarkMat}
        />

        {/* Ribbed tilted crew-neck collar */}
        <mesh
          position={[0, 0.68, 0.015]}
          rotation={[Math.PI / 2 + 0.22, 0, 0]}
          scale={[1.02, 0.82, 1]}
          geometry={assets.collarGeo}
          material={assets.collarMat}
          castShadow
        />
        <mesh
          position={[0, 0.68, 0.015]}
          rotation={[Math.PI / 2 + 0.22, 0, 0]}
          scale={[1.02, 0.82, 1]}
          geometry={assets.collarGeo}
          material={assets.inkThinMat}
        />

        {/* Rounded bottom hem welt */}
        <mesh
          position={[0, -0.82, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[1.11, 0.61, 1]}
          geometry={assets.hemRingGeo}
          material={assets.hemMat}
        />
        <mesh
          position={[0, -0.82, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[1.11, 0.61, 1]}
          geometry={assets.hemRingGeo}
          material={assets.inkThinMat}
        />

        {/* Left Contoured Short Sleeve + Shoulder Cap + Yellow Cuff */}
        <group position={[-0.78, 0.36, 0]} rotation={[0, 0, -0.66]}>
          <mesh
            position={[0, 0.26, 0]}
            scale={[1.05, 0.92, 0.95]}
            geometry={assets.shoulderCapGeo}
            material={assets.sleeveMat}
          />
          <mesh
            position={[0, 0.26, 0]}
            scale={[1.05, 0.92, 0.95]}
            geometry={assets.shoulderCapGeo}
            material={assets.inkMat}
          />
          <mesh
            geometry={assets.sleeveGeo}
            material={assets.sleeveMat}
            castShadow
          />
          <mesh geometry={assets.sleeveGeo} material={assets.inkMat} />
          <mesh
            geometry={assets.sleeveInnerGeo}
            material={assets.innerDarkMat}
          />
          <mesh
            position={[0, -0.31, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={[1.06, 0.94, 1]}
            geometry={assets.cuffRingGeo}
            material={assets.cuffMat}
          />
          <mesh
            position={[0, -0.31, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={[1.06, 0.94, 1]}
            geometry={assets.cuffRingGeo}
            material={assets.inkThinMat}
          />
        </group>

        {/* Right Contoured Short Sleeve + Shoulder Cap + Yellow Cuff */}
        <group position={[0.78, 0.36, 0]} rotation={[0, 0, 0.66]}>
          <mesh
            position={[0, 0.26, 0]}
            scale={[1.05, 0.92, 0.95]}
            geometry={assets.shoulderCapGeo}
            material={assets.sleeveMat}
          />
          <mesh
            position={[0, 0.26, 0]}
            scale={[1.05, 0.92, 0.95]}
            geometry={assets.shoulderCapGeo}
            material={assets.inkMat}
          />
          <mesh
            geometry={assets.sleeveGeo}
            material={assets.sleeveMat}
            castShadow
          />
          <mesh geometry={assets.sleeveGeo} material={assets.inkMat} />
          <mesh
            geometry={assets.sleeveInnerGeo}
            material={assets.innerDarkMat}
          />
          <mesh
            position={[0, -0.31, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={[1.06, 0.94, 1]}
            geometry={assets.cuffRingGeo}
            material={assets.cuffMat}
          />
          <mesh
            position={[0, -0.31, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={[1.06, 0.94, 1]}
            geometry={assets.cuffRingGeo}
            material={assets.inkThinMat}
          />
        </group>
      </group>

      {/* Orbiting comic star accents */}
      <group ref={starRingRef} position={[0, 0.14, 0]}>
        {[
          [1.24, 0.62, 0.22],
          [-1.22, -0.22, 0.42],
          [0.94, -0.42, -0.72],
          [-0.94, 0.7, -0.52],
        ].map(([x, y, z], idx) => (
          <group key={idx} position={[x, y, z]}>
            <mesh geometry={assets.starGeo} material={assets.starMat} />
            <mesh geometry={assets.starGeo} material={assets.inkThinMat} />
          </group>
        ))}
      </group>

      {/* Cel-shaded showcase turntable pedestal */}
      <group position={[0, -1.16, 0]}>
        <mesh
          geometry={assets.pedestalGeo}
          material={assets.pedestalMat}
          receiveShadow
        />
        <mesh geometry={assets.pedestalGeo} material={assets.inkMat} />
        <mesh
          position={[0, 0.09, 0]}
          geometry={assets.pedestalTopGeo}
          material={assets.pedestalTopMat}
        />
      </group>
    </group>
  );
};

export const DitaShirt3D: React.FC<DitaShirt3DProps> = ({ style }) => {
  return (
    <div className="relative h-60 w-full overflow-hidden rounded-2xl border-[3px] border-[#181822] bg-gradient-to-b from-[#74d3ff] via-[#b8ecff] to-[#fff5d6] sm:h-68">
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0, 0.2, 3.55], fov: 38 }}
        gl={{ antialias: true, alpha: false }}
      >
        <color attach="background" args={['#9ce0ff']} />
        <ambientLight intensity={0.84} color="#ffffff" />
        <hemisphereLight args={['#ffffff', '#ffe5a3', 0.62]} />
        <directionalLight position={[4, 6, 5]} intensity={1.75} color="#fff9eb" />
        <directionalLight position={[-4, 2, -4]} intensity={0.6} color="#9cdbff" />

        <ProductionShirtMesh style={style} />

        <OrbitControls
          enablePan={false}
          enableZoom={false}
          autoRotate
          autoRotateSpeed={2.1}
          minPolarAngle={Math.PI * 0.28}
          maxPolarAngle={Math.PI * 0.65}
        />
      </Canvas>

      <div className="pointer-events-none absolute right-2.5 bottom-2.5 rounded-lg border-2 border-[#181822] bg-[#fff8e2] px-2.5 py-1 text-[11px] font-extrabold text-[#181822] shadow-[2px_2px_0_#181822]">
        Geser untuk putar 3D
      </div>
    </div>
  );
};
