import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PROBE_SIZE, type ProbeGrid } from '#lib/shared/map/probes.ts';
import { ProbeLight } from './probeLight.ts';

const grid: ProbeGrid = {
	count: [2, 2, 2],
	origin: [0, 0, 0],
	spacing: [1, 1],
	data: new Float32Array(8 * PROBE_SIZE).fill(0.5)
};

function render(mesh: THREE.Mesh): void {
	mesh.onBeforeRender(
		{} as THREE.WebGLRenderer,
		new THREE.Scene(),
		new THREE.Camera(),
		mesh.geometry,
		mesh.material as THREE.Material,
		new THREE.Group()
	);
}

describe('ProbeLight', () => {
	it('lights a clone of a material it has already lit (#151)', () => {
		const light = new ProbeLight();
		light.setRooms([{ grid, position: [0, 0, 0] }]);
		const scene = new THREE.Scene();
		const first = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
		scene.add(first);
		light.update(scene, 1);
		render(first);

		// three clones userData through JSON: the clone must not take the original's uniform with it.
		const second = new THREE.Mesh(first.geometry, (first.material as THREE.Material).clone());
		second.position.set(0.5, 0.5, 0.5);
		scene.add(second);
		light.update(scene, 1);
		expect(() => render(second)).not.toThrow();
	});

	it('lights a cloned object again', () => {
		const light = new ProbeLight();
		light.setRooms([{ grid, position: [0, 0, 0] }]);
		const scene = new THREE.Scene();
		const first = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
		scene.add(first);
		light.update(scene, 1);
		const copy = first.clone();
		scene.add(copy);
		light.update(scene, 1);
		expect(() => render(copy)).not.toThrow();
	});
});
