import { useState } from 'react';
import { CombatSession } from '../engine/session';
import { generateMap } from '../engine/mapgen';
import { DEFAULT_RULES, type RulesConfig } from '../engine/rules';
import { DEFAULT_MAP_SPEC, type MapSpec } from '../engine/terrain';
import { CombatScreen } from './CombatScreen';
import { CreationWizard } from './creation/CreationWizard';
import { characterById, loadCustoms, saveCustoms, type CustomCharacter } from './customCharacters';
import { HomeScreen } from './HomeScreen';
import { OverworldScreen } from '../overworld/ui/OverworldScreen';
import { SetupScreen, type FighterSetup } from './SetupScreen';

export interface FightConfig {
  fighters: FighterSetup[];
  seed: number;
  rules: Partial<RulesConfig>;
  /** The battlefield: setting, size and layout seed. */
  map?: MapSpec;
  pauseAfterEachAction: boolean;
}

export type Section = 'home' | 'creation' | 'combat' | 'overworld';

export function App() {
  const [section, setSection] = useState<Section>('home');
  const [fight, setFight] = useState<{ session: CombatSession; config: FightConfig } | null>(null);
  const [lastConfig, setLastConfig] = useState<FightConfig | null>(null);
  const [customs, setCustoms] = useState<CustomCharacter[]>(loadCustoms);
  const [notice, setNotice] = useState<string | null>(null);
  const changeCustoms = (list: CustomCharacter[]) => {
    setCustoms(list);
    saveCustoms(list);
  };

  const start = (config: FightConfig) => {
    const session = new CombatSession(
      config.fighters.map((f) => ({ sheet: characterById(f.presetId, customs), team: f.team, controller: f.controller, pos: f.pos, hidden: f.hidden })),
      config.seed,
      config.rules,
      generateMap(config.map ?? { ...DEFAULT_MAP_SPEC, seed: config.seed }, { ...DEFAULT_RULES, ...config.rules }.grid),
    );
    setLastConfig(config);
    setFight({ session, config });
  };

  /** A character from the builder joins the simulator's custom characters and takes side A's first place. */
  const sendToSimulator = (c: CustomCharacter) => {
    changeCustoms([...customs.filter((x) => x.id !== c.id), c]);
    const rules = { ...(lastConfig?.rules ?? {}), ...(c.sheet.eastern ? { easternWarriors: true } : {}) };
    const others = (lastConfig?.fighters ?? [{ key: 'b1', presetId: 'barbarian', controller: 'ai' as const, team: 1 }]).filter((f) => f.team !== 0);
    setLastConfig({
      fighters: [{ key: `built-${c.id}`, presetId: c.id, controller: 'human', team: 0 }, ...others],
      seed: Math.floor(Math.random() * 1e6),
      rules,
      map: lastConfig?.map,
      pauseAfterEachAction: lastConfig?.pauseAfterEachAction ?? false,
    });
    setFight(null);
    setNotice(`${c.sheet.name} has been added to the simulator's characters and placed on side A.`);
    setSection('combat');
  };

  const home = () => {
    setNotice(null);
    setSection('home');
  };

  if (section === 'home') return <HomeScreen onPick={setSection} customs={customs.length} />;
  if (section === 'creation') return <CreationWizard onHome={home} onSendToSimulator={sendToSimulator} />;
  if (section === 'overworld') return <OverworldScreen customs={customs} onHome={home} />;
  if (!fight)
    return (
      <SetupScreen
        key={lastConfig?.fighters.map((f) => f.presetId).join() ?? 'new'}
        initial={lastConfig}
        customs={customs}
        onCustomsChange={changeCustoms}
        onStart={start}
        onHome={home}
        notice={notice}
      />
    );
  return (
    <CombatScreen
      key={fight.session.state.seed + ':' + fight.config.fighters.map((f) => f.presetId).join()}
      session={fight.session}
      config={fight.config}
      onNewFight={() => setFight(null)}
      onRematch={() => start({ ...fight.config, seed: Math.floor(Math.random() * 1e6) })}
    />
  );
}
