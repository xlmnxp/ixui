import { useCallback, useState } from "react";
import { Boxes, Database, Globe, Image as ImageIcon, ListTree, Network, UserCog } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { VerticalTabs } from "../components/vertical-tabs";
import type { VerticalTabItem } from "../components/vertical-tabs";
import { SplitPane } from "../components/split-pane";
import { PageBar } from "../components/page-bar";
import type { BarState } from "../components/page-bar";
import { CreateInstanceWizard } from "../components/create-instance-wizard";
import { useStore } from "../state/store";
import { currentProjectStore } from "../state/projects";
import { ALL_PROJECTS } from "../api/client";
import { InstancesPage } from "./instances";
import { ImagesPage } from "./images";
import { ProfilesPage } from "./profiles";
import { NetworksPage } from "./networks";
import { StoragePage } from "./storage";
import { AddressSetsPage, NetworkZonesPage } from "./network-zones";

const TAB_KEYS = ["instances", "images", "profiles", "networks", "zones", "address-sets", "storage"] as const;
type TabKey = (typeof TAB_KEYS)[number];

const TABS: VerticalTabItem[] = [
  { key: "instances", label: "Instances", icon: <Boxes size={14} /> },
  { key: "images", label: "Images", icon: <ImageIcon size={14} /> },
  { key: "profiles", label: "Profiles", icon: <UserCog size={14} /> },
  { key: "networks", label: "Networks", icon: <Network size={14} /> },
  { key: "zones", label: "Network zones", icon: <Globe size={14} /> },
  { key: "address-sets", label: "Address sets", icon: <ListTree size={14} /> },
  { key: "storage", label: "Storage pools", icon: <Database size={14} /> },
];

export function ProjectOverview() {
  const project = useStore(currentProjectStore);
  const [searchParams, setSearchParams] = useSearchParams();
  const [wizardOpen, setWizardOpen] = useState(false);
  const [tabBar, setTabBar] = useState<BarState | null>(null);
  const tabParam = searchParams.get("tab");
  const tab: TabKey = TAB_KEYS.includes(tabParam as TabKey) ? (tabParam as TabKey) : "instances";

  const setTab = (key: string) => {
    setSearchParams({ tab: key }, { replace: false });
  };

  const openCreate = useCallback(() => setWizardOpen(true), []);

  return (
    <div className="flex h-full flex-col" data-testid="project-overview">
      <PageBar title={project === ALL_PROJECTS ? "All projects" : `Project ${project}`} actions={tabBar?.actions} />
      <div className="min-h-0 flex-1">
        <SplitPane
          initial={20}
          min={12}
          left={<VerticalTabs tabs={TABS} active={tab} onChange={setTab} />}
          right={
            // Remount on a project switch: lists reload and no dialog keeps pointing at the old project.
            <div key={project} className="h-full overflow-auto">
              {tab === "instances" && <InstancesPage onCreate={openCreate} registerBar={setTabBar} />}
              {tab === "images" && <ImagesPage registerBar={setTabBar} />}
              {tab === "profiles" && <ProfilesPage registerBar={setTabBar} />}
              {tab === "networks" && <NetworksPage registerBar={setTabBar} />}
              {tab === "zones" && <NetworkZonesPage registerBar={setTabBar} />}
              {tab === "address-sets" && <AddressSetsPage registerBar={setTabBar} />}
              {tab === "storage" && <StoragePage registerBar={setTabBar} />}
            </div>
          }
        />
      </div>
      <CreateInstanceWizard open={wizardOpen} onClose={() => setWizardOpen(false)} />
    </div>
  );
}
