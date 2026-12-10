import { useEffect, useState } from 'react'
import { newCampaign, launch, finishBattle, buy, hire, toggleSquad, layLow, load, save, loadMemorial, addToMemorial } from './game/campaign.js'
import Title from './ui/Title.jsx'
import Hq from './ui/Hq.jsx'
import Battle from './ui/Battle.jsx'
import { Result, Over } from './ui/Result.jsx'
import Memorial from './ui/Memorial.jsx'
import Help from './ui/Help.jsx'

export default function App() {
  const [campaign, setCampaign] = useState(load)
  const [screen, setScreen] = useState('title')
  const [result, setResult] = useState(null)
  const [back, setBack] = useState('title')

  // Every change is saved right away, including each move in a battle.
  useEffect(() => { save(campaign) }, [campaign])
  // The shared "Report a problem" link only shows on menu screens.
  useEffect(() => { document.body.dataset.screen = screen }, [screen])

  const open = (s, from = screen) => { setBack(from); setScreen(s) }

  const start = () => { setCampaign(newCampaign()); setScreen('hq') }
  const resume = () => setScreen(campaign.over ? 'over' : campaign.battle ? 'battle' : 'hq')

  const finish = battle => {
    const r = finishBattle({ ...campaign, battle })
    addToMemorial(r.fallen)
    setCampaign(r.campaign)
    setResult(r)
    setScreen('result')
  }

  switch (screen) {
    case 'hq':
      return <Hq c={campaign}
        onLaunch={() => { setCampaign(launch(campaign)); setScreen('battle') }}
        onBuy={id => setCampaign(buy(campaign, id))}
        onHire={role => setCampaign(hire(campaign, role))}
        onToggle={id => setCampaign(toggleSquad(campaign, id))}
        onLayLow={() => setCampaign(layLow(campaign))}
        onMemorial={() => open('memorial')} onHelp={() => open('help')} onTitle={() => setScreen('title')} />
    case 'battle':
      return <Battle battle={campaign.battle}
        onChange={b => setCampaign(c => ({ ...c, battle: b }))}
        onFinish={finish} onHelp={() => open('help')} onExit={() => setScreen('title')} />
    case 'result':
      return <Result r={result} c={campaign} onNext={() => setScreen(campaign.over ? 'over' : 'hq')} />
    case 'over':
      return <Over c={campaign} onMemorial={() => open('memorial')} onNew={start} />
    case 'memorial':
      return <Memorial list={loadMemorial()} onBack={() => setScreen(back)} />
    case 'help':
      return <Help onBack={() => setScreen(back)} />
    default:
      return <Title hasSave={!!campaign} c={campaign} onContinue={resume} onNew={start}
        onHelp={() => open('help', 'title')} onMemorial={() => open('memorial', 'title')} />
  }
}
