import { Icon } from './bits.jsx'

export default function Help({ onBack }) {
  return (
    <div className="page">
      <header className="plain-top">
        <button className="icon-btn" data-pad-back onClick={onBack} aria-label="Back"><Icon name="back" /></button>
        <h2>How to play</h2>
      </header>
      <div className="scroll help">
        <h3>Your turn</h3>
        <ul>
          <li>Each crew member gets <b>2 actions</b> per turn.</li>
          <li><b>Move</b>: tap a <span className="blue">blue</span> tile, then tap it again to go (1 action). <span className="yellow">Yellow</span> tiles are a dash and use both actions.</li>
          <li><b>Shoot</b>: tap an enemy (or the Shoot button) to see your hit chance first, then press FIRE. Shooting ends that person's turn.</li>
          <li><b>Reload</b>: 1 action. The dots under the health bar are shots left.</li>
          <li><b>Hide</b>: ends the turn but makes you much harder to hit and stops big hits until your next turn.</li>
          <li><b>Watch</b> (overwatch): ends the turn. The first enemy that moves where you can see it gets shot at (a bit harder to hit, no crits).</li>
          <li><b>Class skill</b>: each person has one. The number on the button is turns until it is ready again.</li>
        </ul>
        <h3>Classes</h3>
        <ul>
          <li><b>Muscle</b> · Charge: run up to an enemy and hit them. Cover does not help them.</li>
          <li><b>Shooter</b> · Aim: next shot +20% to hit and +20% crit.</li>
          <li><b>Runner</b> · Sprint: 1 extra action this turn.</li>
          <li><b>Fixer</b> · Patch: heal 4 on yourself or someone next to you, 2 per op.</li>
        </ul>
        <h3>Cover</h3>
        <ul>
          <li>Stand next to cover. Shields on the tile show it. Crates and low walls are <b>half cover</b> (−20% to hit you). Walls, cars and dumpsters are <b>full cover</b> (−40%).</li>
          <li>Cover only works if it is between you and the shooter. Get around the side and the target is <b className="flank">FLANKED</b>: easier to hit and much more likely to crit.</li>
          <li>Close shots are easier. Long shots are harder.</li>
        </ul>
        <h3>Enemies</h3>
        <ul>
          <li><b>Corner Boy</b>: weak, quick.</li>
          <li><b>Goon</b>: tougher, holds cover.</li>
          <li><b>Bat Swinger</b>: rushes you and only hits up close, but cover does not help. Shoot him before he gets there.</li>
          <li><b>Big Wrench</b> (boss): lots of health, takes 1 less damage from every hit.</li>
        </ul>
        <h3>Between ops</h3>
        <ul>
          <li>Pick up to 3 crew for each op. Hire recruits at HQ (you pick the class).</li>
          <li>Win an op to get paid. Spend cash on recruits and in the Armory.</li>
          <li>Takedowns earn ranks: Corporal (2), Sergeant (5), Lieutenant (9). Each rank adds aim and health.</li>
          <li>Anyone who comes back hurt <b>sits out</b> 1 day per health lost. Ops are 3 days apart; you can also lay low to let them heal.</li>
          <li>Anyone who drops to 0 health is <b>gone for good</b> and goes on the Memorial wall. Lose everyone with no cash to hire and the campaign is over.</li>
          <li>The game saves after every move. You can close the tab and pick up where you left off.</li>
        </ul>
      </div>
    </div>
  )
}
