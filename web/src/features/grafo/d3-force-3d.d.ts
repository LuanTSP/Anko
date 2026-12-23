// Tipos mínimos do d3-force-3d (o motor de forças do force-graph; o pacote não traz tipos).
declare module "d3-force-3d" {
  interface Forca<N> {
    (alpha: number): void;
    initialize?: (nodes: N[], ...args: unknown[]) => void;
  }
  interface Colisao<N> extends Forca<N> {
    radius(r: number | ((n: N) => number)): Colisao<N>;
    strength(s: number): Colisao<N>;
    iterations(i: number): Colisao<N>;
  }
  interface Posicao<N> extends Forca<N> {
    strength(s: number | ((n: N) => number)): Posicao<N>;
  }
  export function forceCollide<N>(radius?: number | ((n: N) => number)): Colisao<N>;
  export function forceX<N>(x?: number): Posicao<N>;
  export function forceY<N>(y?: number): Posicao<N>;
}
