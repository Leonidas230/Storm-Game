/**
 * Utility module for computing floor surface axes, playable radii, and conversions between 2D surface coordinates and 3D world positions.
 */

/** Local axis of a BasePart that acts as the surface normal for floor placement. */
export type FloorSurfaceAxis = "X" | "Y" | "Z";

/** Describes the orientation, usable radius, and normal direction of a floor part's top surface. */
export interface FloorSurfaceLayout {
	axis: FloorSurfaceAxis;
	radius: number;
	normalSign: number;
}

/** Two-dimensional local coordinates on a floor surface plane. */
export interface FloorSurfaceCoordinates {
	x: number;
	z: number;
}

export function getFloorSurfaceLayout(floor: BasePart): FloorSurfaceLayout {
	let axis: FloorSurfaceAxis;
	let firstPlaneSize: number;
	let secondPlaneSize: number;
	let normal: Vector3;

	if (floor.Size.X <= floor.Size.Y && floor.Size.X <= floor.Size.Z) {
		axis = "X";
		firstPlaneSize = floor.Size.Y;
		secondPlaneSize = floor.Size.Z;
		normal = floor.CFrame.RightVector;
	} else if (floor.Size.Y <= floor.Size.Z) {
		axis = "Y";
		firstPlaneSize = floor.Size.X;
		secondPlaneSize = floor.Size.Z;
		normal = floor.CFrame.UpVector;
	} else {
		axis = "Z";
		firstPlaneSize = floor.Size.X;
		secondPlaneSize = floor.Size.Y;
		normal = floor.CFrame.ZVector;
	}

	return {
		axis,
		radius: math.max(0, math.min(firstPlaneSize, secondPlaneSize) / 2 - 8),
		normalSign: normal.Dot(new Vector3(0, 1, 0)) >= 0 ? 1 : -1,
	};
}

export function getFloorSurfacePosition(
	floor: BasePart,
	surface: FloorSurfaceLayout,
	x: number,
	z: number,
): Vector3 {
	if (surface.axis === "X") {
		return floor.CFrame.PointToWorldSpace(
			new Vector3(surface.normalSign * floor.Size.X / 2, x, z),
		);
	}
	if (surface.axis === "Y") {
		return floor.CFrame.PointToWorldSpace(
			new Vector3(x, surface.normalSign * floor.Size.Y / 2, z),
		);
	}
	return floor.CFrame.PointToWorldSpace(
		new Vector3(x, z, surface.normalSign * floor.Size.Z / 2),
	);
}

export function getFloorSurfaceCoordinates(
	floor: BasePart,
	surface: FloorSurfaceLayout,
	position: Vector3,
): FloorSurfaceCoordinates {
	const localPosition = floor.CFrame.PointToObjectSpace(position);
	if (surface.axis === "X") {
		return { x: localPosition.Y, z: localPosition.Z };
	}
	if (surface.axis === "Y") {
		return { x: localPosition.X, z: localPosition.Z };
	}
	return { x: localPosition.X, z: localPosition.Y };
}
