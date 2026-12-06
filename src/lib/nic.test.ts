import { nicDeviceForNetwork } from "./nic";

describe("nicDeviceForNetwork", () => {
  it("references managed networks by name so incusd derives the NIC type", () => {
    // A managed macvlan network cannot be expressed as nictype=bridged + parent.
    expect(nicDeviceForNetwork({ name: "macvlan", type: "macvlan", managed: true })).toEqual({
      type: "nic",
      network: "macvlan",
    });
    expect(nicDeviceForNetwork({ name: "incusbr0", type: "bridge", managed: true })).toEqual({
      type: "nic",
      network: "incusbr0",
    });
    expect(nicDeviceForNetwork({ name: "ovn0", type: "ovn", managed: true })).toEqual({
      type: "nic",
      network: "ovn0",
    });
  });

  it("attaches unmanaged interfaces with the matching nictype", () => {
    expect(nicDeviceForNetwork({ name: "eno1", type: "physical", managed: false })).toEqual({
      type: "nic",
      nictype: "macvlan",
      parent: "eno1",
    });
    expect(nicDeviceForNetwork({ name: "br0", type: "bridge", managed: false })).toEqual({
      type: "nic",
      nictype: "bridged",
      parent: "br0",
    });
  });
});
