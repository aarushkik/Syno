import { github } from "./github";
import { samples } from "./samples";
import type { Connector } from "./types";

/** Every connector the app knows. Add new ones here. */
export const CONNECTORS: Connector[] = [github, ...samples];
export const connectorById = (id: string): Connector | undefined => CONNECTORS.find((c) => c.id === id);
export type { Connector, ConnectorItem, ConnectorSetup } from "./types";
