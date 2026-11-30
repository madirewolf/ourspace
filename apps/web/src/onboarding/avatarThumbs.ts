import * as THREE from "three";
import { buildFigure, headHeight } from "@ourspace/avatar";
import type { AvatarDoc } from "@ourspace/core";

/**
 * Small still pictures of an avatar, so every choice in the builder can show
 * what it will look like on this very person instead of only naming it.
 * One hidden renderer is shared by every thumbnail and made on first use.
 */

export type ThumbFrame = "head" | "chest" | "outfit" | "figure";

const SIZE = 132;

interface Studio {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
}

let studio: Studio | null | undefined;

function getStudio(): Studio | null {
  if (studio !== undefined) return studio;
  try {
    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(SIZE, SIZE, false);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight("#fff1e4", "#f6c3b4", 1.05));
    const key = new THREE.DirectionalLight("#ffe6cf", 2.3);
    key.position.set(2.6, 4.2, 4);
    const rim = new THREE.DirectionalLight("#ffc857", 0.9);
    rim.position.set(-3, 2.6, -3.4);
    scene.add(key, rim);
    studio = { renderer, scene, camera: new THREE.PerspectiveCamera(24, 1, 0.1, 30) };
  } catch {
    // No WebGL: the builder falls back to plain word labels.
    studio = null;
  }
  return studio;
}

/** A PNG data URL of the avatar, or null where WebGL is unavailable. */
export function renderThumb(doc: AvatarDoc, frame: ThumbFrame): string | null {
  const s = getStudio();
  if (!s) return null;
  const { figure, dispose } = buildFigure(doc);
  figure.rotation.y = 0.34;
  s.scene.add(figure);
  if (frame === "head") {
    const y = headHeight(doc) + 0.02;
    s.camera.position.set(0, y + 0.08, 2.95);
    s.camera.lookAt(0, y, 0);
  } else if (frame === "chest") {
    s.camera.position.set(0, 1.12, 2.2);
    s.camera.lookAt(0, 1.04, 0);
  } else if (frame === "outfit") {
    s.camera.position.set(0, 0.98, 3.5);
    s.camera.lookAt(0, 0.9, 0);
  } else {
    s.camera.position.set(0, 1.2, 4.9);
    s.camera.lookAt(0, 1.06, 0);
  }
  s.renderer.render(s.scene, s.camera);
  const url = s.renderer.domElement.toDataURL("image/png");
  s.scene.remove(figure);
  dispose();
  return url;
}

interface Job {
  doc: AvatarDoc;
  frame: ThumbFrame;
  done: (url: string | null) => void;
  cancelled: boolean;
}

const queue: Job[] = [];
let draining = false;

function drain() {
  const job = queue.shift();
  if (!job) {
    draining = false;
    return;
  }
  if (!job.cancelled) job.done(renderThumb(job.doc, job.frame));
  // One picture, then let the page draw a frame, so the big figure beside
  // the choices keeps moving while its thumbnails fill in.
  requestAnimationFrame(() => window.setTimeout(drain, 0));
}

/** Ask for a thumbnail when there is a free moment. Returns a way to cancel. */
export function requestThumb(
  doc: AvatarDoc,
  frame: ThumbFrame,
  done: (url: string | null) => void,
): () => void {
  const job: Job = { doc, frame, done, cancelled: false };
  queue.push(job);
  if (!draining) {
    draining = true;
    requestAnimationFrame(() => window.setTimeout(drain, 0));
  }
  return () => {
    job.cancelled = true;
  };
}
