// Shared shapes for the dataset in helpers/localDB.ts.
// (Previously these were written inline in loose JS and never declared globally.)

export type GraphNode = {
  id: string;
  group: number;
  label: string;
  subgroup?: string;
  level?: number;
  chainId?: number | string;
  short?: string;
  img?: string;
  imgOnline?: string;
  url?: string;
  explorer?: string;
  graphUrl?: string;
  query?: string;
  search?: string;
  widget?: string;
  contract?: string;
};

export type GraphLink = {
  target: any;
  source: any;
  strength?: number;
  distance?: number;
  curvature?: number;
  rotation?: number;
  contract?: string;
  contract1?: string;
};

// Historical alias used across the original code.
export type Node = GraphNode;
export type Link = GraphLink;
export type Any = any;
