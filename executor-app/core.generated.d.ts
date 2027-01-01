export function create(): {
  memory: { readonly buffer: ArrayBuffer };
  blood_alloc(size: number, alignment: number): number;
  blood_free(offset: number, size: number): void;
  dispatch(offset: number, size: number, output: number, capacity: number): number;
};
