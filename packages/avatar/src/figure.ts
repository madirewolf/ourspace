import * as THREE from "three";
import type { AvatarDoc } from "@ourspace/core";
import { makeClay } from "./clay";
import { buildOf, disposeSculpture, HEAD_CENTRE, HEAD_SQUASH, sculpt, type Bone } from "./sculpt";

/**
 * The same clay person as <Avatar>, assembled once in its rest pose without
 * React, for places that only need a still: thumbnails, share images.
 */
export function buildFigure(doc: AvatarDoc): { figure: THREE.Group; dispose: () => void } {
  const sculpture = sculpt(doc);
  const materials = makeClay(doc, false);
  const build = buildOf(doc);

  const part = (bone: Bone, position: [number, number, number], parent: THREE.Object3D) => {
    const group = new THREE.Group();
    group.position.set(...position);
    for (const [clay, geometry] of Object.entries(sculpture[bone])) {
      group.add(new THREE.Mesh(geometry, materials[clay as keyof typeof materials]));
    }
    parent.add(group);
    return group;
  };

  const figure = new THREE.Group();
  figure.scale.setScalar(build.height);
  for (const side of [1, -1]) {
    const thigh = part("thigh", [side * 0.118, 0.7, 0], figure);
    const shin = part("shin", [0, -0.38, 0], thigh);
    part("foot", [0, -0.32, 0.065], shin);
    const arm = part("arm", [side * build.shoulder, 1.24, 0], figure);
    if (side === -1) part("held", [0, 0, 0], arm);
  }
  part("torso", [0, 0, 0], figure);
  const head = part("head", [0, 1.43 + HEAD_CENTRE[1] * build.head, 0], figure);
  head.scale.set(
    HEAD_SQUASH[0] * build.head,
    HEAD_SQUASH[1] * build.head,
    HEAD_SQUASH[2] * build.head,
  );

  return {
    figure,
    dispose: () => {
      disposeSculpture(sculpture);
      for (const material of Object.values(materials)) material.dispose();
    },
  };
}

/** World height of the middle of the head, for framing a portrait. */
export function headHeight(doc: AvatarDoc): number {
  const build = buildOf(doc);
  return (1.43 + HEAD_CENTRE[1] * build.head) * build.height;
}
