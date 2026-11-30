import { useEffect, useState } from "react";
import type * as THREE from "three";
import { imageTexture } from "../room/roomArt";

/** Load images as textures; disposes them when the list changes or unmounts. */
export function useImageTextures(srcs: string[], width: number, height: number) {
  const key = srcs.join("|");
  const [textures, setTextures] = useState<{ key: string; list: (THREE.Texture | null)[] }>({
    key: "",
    list: [],
  });
  useEffect(() => {
    let alive = true;
    let made: (THREE.Texture | null)[] = [];
    const list = key ? key.split("|") : [];
    void Promise.all(list.map((src) => imageTexture(src, width, height).catch(() => null))).then(
      (result) => {
        made = result;
        if (alive) setTextures({ key, list: result });
        else result.forEach((texture) => texture?.dispose());
      },
    );
    return () => {
      alive = false;
      made.forEach((texture) => texture?.dispose());
    };
  }, [key, width, height]);
  return textures.key === key ? textures.list : [];
}
