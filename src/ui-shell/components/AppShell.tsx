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
        <div
          id="v44CrossPageDefeatRetryBar"
          className="hidden px-3 py-2 rounded-lg bg-[#221610] border border-amber-500/80 text-xs flex flex-wrap items-center justify-between gap-2"
        ></div>
        <BattleExpeditionView snapshot={snapshot} />
        <InventoryVaultView snapshot={snapshot} />
        <WorkshopCubeView snapshot={snapshot} />
        <HolyGrailSanctuaryView snapshot={snapshot} />
        <CharacterMasteryView snapshot={snapshot} />
        <HoradricCodexView snapshot={snapshot} />
      </main>
      <div id="v44ActionModalRoot" className="hidden fixed inset-0 z-[95] bg-black/80 backdrop-blur-[2px] flex items-center justify-center p-3"></div>
      <div id="v49JewelConfirmModal" className="hidden fixed inset-0 z-[96] bg-black/82 backdrop-blur-[2px] flex items-center justify-center p-3"></div>
      <MobileTacticalDock snapshot={snapshot} />
    </Fragment>
  );
}
