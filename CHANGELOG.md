# Changelog

## 26.12.5-alpha (2026-12-22)

### Bug fixes

- ask before Back or Forward discards unsaved changes (0d4e854)

## 26.12.4-alpha (2026-12-22)

### Bug fixes

- use a consistent arrow in dropdowns (1794dee)
- apply actions to the project each resource belongs to (e05fb06)

## 26.12.3-alpha (2026-12-22)

### Features

- add instance filters and attention dashboard, fix volume resize and ISO import (00d9bd3)

## 26.12.2-alpha (2026-12-22)

### Bug fixes

- show why instances and operations fail (819dcd0)

## 26.12.1-alpha (2026-12-22)

### Bug fixes

- prevent false success messages and accidental data loss (36b1739)

## 26.12.0-alpha (2026-12-06)

### Bug fixes

- **wizard:** attach managed networks by name so macvlan instances can be created (8730ddb)

## 26.11.8-alpha (2026-11-20)

### Bug fixes

- **release:** publish alpha releases without the pre-release flag (10d3ce2)

## 26.11.7-alpha (2026-11-20)

### Bug fixes

- **wizard:** include NIC device type when creating an instance (ec1346c)

## 26.11.6-alpha (2026-11-16)

### Features

- **overview:** loading placeholders for all chart rows (484ff12)

### Bug fixes

- **overview:** charts that never report data stop pulsing and show a dash (033116b)

### Performance

- **overview:** 5s chart grace with a warm metrics sample (6514168)

## 26.11.5-alpha.1 (2026-11-16)

### Features

- **gallery:** copy button tooltip, icons and copy demos (1afe965)
- alpha release channel in the app and pipeline; copy buttons for overview IPs (6af487f)

## 26.11.4 (2026-11-14)

### Features

- **kv:** bool rows show a switch in display mode; spacing under network tabs (3dc7e90)
- **networks:** complete security.acls from the project ACL list (6359a8c)
- **networks:** prefixes and one manage window with settings, leases, forwards and LBs; window icons (36e453e)
- **instances:** containers open a shell by default; probe bash then sh (9b58785)

### Bug fixes

- **networks:** one tab bar for the manage window; no nested link tabs (5138538)
- **networks:** drop the unsupported up/down state control (d3a98ff)

## 26.11.3 (2026-11-10)

### Features

- **palette:** open an instance console from Ctrl+K (fbd5d85)

## 26.11.2 (2026-11-10)

### Features

- **projects:** open the project editor in the large window shell (c3d613d)
- **dialogs:** guard closing editors with unsaved changes (dcc73af)
- **sidebar:** tooltips for the search and theme buttons (c7f943a)
- **sidebar:** refresh spins and awaits both fetches (7390d2f)
- **sidebar:** replace expand-all with refresh in the explorer bar (e4e8450)
- **sidebar:** tint the explorer bar and add tooltips to its actions (51b6a1a)
- **sidebar:** VS Code style collapsible explorer header with icon actions (d205b65)

### Bug fixes

- **theme:** sidebar hover fill that is visible in light mode (b21117d)
- **sidebar:** tint the selected project option for light mode (2fe6c62)
- **sidebar:** flush project picker that fits the rail; tidy section spacing (ee00013)
- **tooltip:** portal the bubble so a centred tooltip is never clipped (ef659df)
- **tooltip:** anchor to the inline end; explorer tooltips drop below (ab27f34)

## 26.11.1 (2026-11-04)

### Features

- **operations:** poll the page and describe image pulls (e961aa3)
- **operations:** show the current stage and survive both progress shapes (d2c6e2b)
- **operations:** live progress in the operations pane and page (7b22b83)
- **wizard:** move pull control above the list; always show the image hint (9fbc222)
- **wizard:** open in the large Window shell (79bd864)
- **dialog:** size tiers; create-instance wizard uses the xl window (1d82843)
- **ui:** SegmentedControl component; type under name in wizard; gallery entry (ec49c71)
- **wizard:** compact segmented control for instance type (2c76c2f)
- **forms:** placeholders across dialogs; simpler type field; gallery error demo (51aca48)
- **forms:** animate field error state and attached chip (221b406)
- **forms:** connected error chips; name message under the field (396e35f)
- **config:** render enumerated values as a combobox; add gallery demo (433ac12)
- **config:** drive value suggestions from the Incus API (92a5818)
- **config:** type- and content-aware value autocomplete (be24eb3)

### Bug fixes

- **create:** wait for the operation with live progress instead of closing early (8467289)
- **window:** viewport-aware body height; wizard fits without scrolling (9dad9b8)
- **wizard:** fit the image step without scrolling (68121d1)
- **wizard:** keep the chosen image across steps; show it in the picker (19586c4)
- **image-picker:** flatter rows, taller list, less nesting (73ba589)
- **forms:** keep field border, borderless inset error chip (7aacb48)
- **color-picker:** theme-aware selection ring for light mode (ca6603b)

## 26.11.0 (2026-11-04)

### Bug fixes

- **instances:** don't show loopback as an instance's IP address (4d7d896)

## 26.10.0 (2026-10-06)

### Features

- **shell:** show the app version in the sidebar footer (2f6385e)
- **shell:** wire up command palette, System group, connection banner and drawer (f074ea5)
- **pages:** stepped editors, bulk actions, backups, identities and zones (134c1f4)
- **dialogs:** add stepped dialogs and move create, copy, move and pull flows onto them (50d14c6)
- **ui:** improve keyboard access, theming and persistence in shared components (701d26d)
- add shared helpers and state for persistence, focus, palette and theme (e88f4c2)
- **api:** add auth, peers, load balancers, backups and project state (532d97b)

### Bug fixes

- **dev:** load the Incus client certificate lazily in the dev proxy (c62f3d4)
