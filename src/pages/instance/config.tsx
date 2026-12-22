import { useCallback, useEffect, useMemo, useState } from "react";
import { instancesApi } from "../../api";
import type { Instance } from "../../api/types";
import { KeyValueEditor } from "../../components/key-value-editor";
import { Loading } from "../../components/loading";
import { toast } from "../../components/toast";
import { validateConfigKey } from "../../lib/config";
import { waitForResult } from "../../lib/operation-result";
import { unsavedStore } from "../../state/unsaved";

export interface ConfigActions {
  save: () => Promise<void>;
  cancel: () => void;
  removeSelected: () => void;
  dirty: boolean;
  saving: boolean;
  selectedCount: number;
}

export interface ConfigTabProps {
  instanceName: string;
  project?: string;
  registerActions?: (actions: ConfigActions | null) => void;
}

export function ConfigTab({ instanceName, project, registerActions }: ConfigTabProps) {
  const [instance, setInstance] = useState<Instance | null>(null);
  const [config, setConfig] = useState<Record<string, string>>({});
  const [description, setDescription] = useState("");
  const [initialConfig, setInitialConfig] = useState<Record<string, string>>({});
  const [initialDescription, setInitialDescription] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const refresh = useCallback(() => {
    instancesApi.get(instanceName, project).then((i) => {
      setInstance(i);
      setConfig(i.config);
      setDescription(i.description);
      setInitialConfig(i.config);
      setInitialDescription(i.description);
      setErrors({});
      setSelectedKeys([]);
    }).catch(() => {});
  }, [instanceName, project]);

  useEffect(refresh, [refresh]);

  const dirty = useMemo(
    () => JSON.stringify(config) !== JSON.stringify(initialConfig) || description !== initialDescription,
    [config, initialConfig, description, initialDescription]
  );

  useEffect(() => {
    unsavedStore.setState(dirty);
    return () => unsavedStore.setState(false);
  }, [dirty]);

  const save = useCallback(async () => {
    const nextErrors: Record<string, string> = {};
    for (const key of Object.keys(config)) {
      const error = validateConfigKey(key);
      if (error) nextErrors[key] = error;
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setSaving(true);
    try {
      await waitForResult(await instancesApi.mergeUpdate(instanceName, { config, description }, project), "Save failed");
      toast("success", "Configuration saved");
      setInitialConfig(config);
      setInitialDescription(description);
    } catch (err) {
      toast("danger", err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }, [instanceName, config, description, project]);

  const cancel = useCallback(() => {
    setConfig(initialConfig);
    setDescription(initialDescription);
    setErrors({});
    setSelectedKeys([]);
  }, [initialConfig, initialDescription]);

  const removeSelected = useCallback(() => {
    if (selectedKeys.length === 0) return;
    const next = { ...config };
    let clearDescription = false;
    for (const key of selectedKeys) {
      if (key === "__description__") {
        clearDescription = true;
        continue;
      }
      delete next[key];
    }
    setConfig(next);
    if (clearDescription) setDescription("");
    setSelectedKeys([]);
  }, [config, selectedKeys]);

  useEffect(() => {
    registerActions?.({ save, cancel, removeSelected, dirty, saving, selectedCount: selectedKeys.length });
    return () => registerActions?.(null);
  }, [registerActions, save, cancel, removeSelected, dirty, saving, selectedKeys.length]);


  if (!instance) return <Loading dataTestId="config-tab" label="Loading configuration…" />;

  return (
    <div data-testid="config-tab">
      <KeyValueEditor
        values={config}
        onChange={setConfig}
        dataTestId="config-editor"
        description={description}
        onDescriptionChange={setDescription}
        selectedKeys={selectedKeys}
        onSelectionChange={setSelectedKeys}
        showToolbar={false}
        stickyHeader
      />
      {Object.values(errors)[0] && <p className="px-3 py-2 text-xs text-red-300">{Object.values(errors)[0]}</p>}
    </div>
  );
}
