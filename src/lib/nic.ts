import type { Network } from "../api/types";

/**
 * NIC device for a network chosen on a create/edit form.
 *
 * Managed networks (bridge, ovn, macvlan, physical) are referenced by name: the
 * daemon derives the NIC type from the network. Writing `nictype=bridged` with a
 * macvlan network's name as `parent` is what incusd rejects with
 * "Specified network must be of type bridge".
 *
 * Unmanaged entries are host interfaces, which a bridged NIC can attach to, but
 * a macvlan interface needs nictype=macvlan.
 */
export function nicDeviceForNetwork(network: Pick<Network, "name" | "type" | "managed">): Record<string, string> {
  if (network.managed) return { type: "nic", network: network.name };
  if (network.type === "macvlan" || network.type === "physical") {
    return { type: "nic", nictype: "macvlan", parent: network.name };
  }
  return { type: "nic", nictype: "bridged", parent: network.name };
}
