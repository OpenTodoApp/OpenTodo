import { afterEach, describe, expect, it } from 'vitest'
import { energyChipLabel, energyLevelsOn, energyName, energyOf, isEnergy, offeredEnergies, ownEnergyHidden, readOwnEnergy, setOwnEnergy } from './energy'

afterEach(() => setOwnEnergy(''))

// OpenSpec change task-energy, D1 and D3.
describe('energy', () => {
  it('reads the stored levels and nothing else', () => {
    expect((['deep', 'medium', 'low', 'minimal'] as const).map((e) => energyOf({ energy: e }))).toEqual(['deep', 'medium', 'low', 'minimal'])
    expect(energyOf({ energy: '' })).toBeNull()
    expect(energyOf({})).toBeNull()
    expect(energyOf(null)).toBeNull()
  })
  it('an unknown value from a later version reads as none', () => {
    expect(energyOf({ energy: 'high' })).toBeNull()
    expect(energyOf({ energy: 'Deep' })).toBeNull()
    expect(isEnergy('high')).toBe(false)
  })
  it('the switch reads as off unless "on"', () => {
    expect([energyLevelsOn(null), energyLevelsOn({ energy: '' }), energyLevelsOn({ energy: 'off' }), energyLevelsOn({ energy: 'yes' }), energyLevelsOn({ energy: 'on' })])
      .toEqual([false, false, false, false, true])
  })
})

// OpenSpec change own-energy-level.
describe('the level of one’s own', () => {
  it('is offered once named, or where a task has it', () => {
    expect(offeredEnergies()).toEqual(['deep', 'medium', 'low'])
    expect(offeredEnergies('minimal')).toEqual(['deep', 'medium', 'low', 'minimal'])
    setOwnEnergy('Plague')
    expect(offeredEnergies()).toEqual(['deep', 'medium', 'low', 'minimal'])
  })
  it('has the person’s name, and "Minimal" without one', () => {
    expect([energyName('minimal'), energyChipLabel('minimal')]).toEqual(['Minimal', 'Minimal energy'])
    setOwnEnergy('Plague')
    expect([energyName('minimal'), energyChipLabel('minimal')]).toEqual(['Plague', 'Plague'])
    expect(energyName('low')).toBe('Low')
  })
  it('reads the name on one line and at most 24 characters', () => {
    expect(readOwnEnergy({ energy_own: '  Sick \n day ' })).toBe('Sick day')
    expect([...readOwnEnergy({ energy_own: '🤒'.repeat(30) })]).toHaveLength(24)
    expect([readOwnEnergy(null), readOwnEnergy({}), readOwnEnergy({ energy_own: 3 as unknown as string })]).toEqual(['', '', ''])
  })
  it('never shows a name this device cannot decrypt', () => {
    const row = { energy_own: 'e2ee:1:x', _e2ee: { raw: { energy_own: 'e2ee:1:x' } } }
    expect(ownEnergyHidden(row, false)).toBe(true)
    expect(readOwnEnergy(row)).toBe('')
    expect(readOwnEnergy({ energy_own: 'Plague' }, true)).toBe('')
  })
})
