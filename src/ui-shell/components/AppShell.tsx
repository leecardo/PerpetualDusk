import { h, Fragment } from '../jsx-runtime';
import type { SimSnapshot } from '../../core-sim/types';
import { HeaderHudBar } from './HeaderHudBar';
import { SystemModalsAndBanners } from './SystemModalsAndBanners';
import { DevInspectorModal } from './DevInspectorModal';
import { CampfireLobbyModal } from './CampfireLobbyModal';
import { BattleExpeditionView } from './BattleExpeditionView';
import { InventoryVaultView } from './InventoryVaultView';
import { WorkshopCubeView } from './WorkshopCubeView';
import { CharacterMasteryView } from './CharacterMasteryView';
import { HolyGrailSanctuaryView } from './HolyGrailSanctuaryView';
import { HoradricCodexView } from './HoradricCodexView';
import { MobileTacticalDock } from './MobileTacticalDock';
import { V41CampfireArchiveBar } from './V41SanctuaryPanels';

export interface AppShellProps {
  snapshot?: SimSnapshot;
}

export function AppShell({ snapshot }: AppShellProps) {
  return (
    <Fragment>
      <HeaderHudBar snapshot={snapshot} />
      <SystemModalsAndBanners snapshot={snapshot} />
      <DevInspectorModal snapshot={snapshot} />
      <CampfireLobbyModal snapshot={snapshot} />
      <V41CampfireArchiveBar />
      <main className="flex-1 max-w-7xl w-full mx-auto p-3 pb-20 space-y-3">
        <BattleExpeditionView snapshot={snapshot} />
        <InventoryVaultView snapshot={snapshot} />
        <WorkshopCubeView snapshot={snapshot} />
        <HolyGrailSanctuaryView snapshot={snapshot} />
        <CharacterMasteryView snapshot={snapshot} />
        <HoradricCodexView snapshot={snapshot} />
      </main>
      <MobileTacticalDock snapshot={snapshot} />
    </Fragment>
  );
}
