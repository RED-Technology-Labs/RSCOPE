import assert from 'node:assert/strict'
import test from 'node:test'
import { investigationViews, productGroups, productNavigation } from '../ui/app/product-navigation.ts'

test('primary navigation has unique product destinations and explicit availability', () => {
  assert.equal(productNavigation.length, 14)
  assert.deepEqual(productGroups.map(group => productNavigation.filter(item => item.group === group).length), [1, 3, 4, 6])
  assert.equal(productNavigation.find(item => item.destination === 'Investigation').label, 'Domains')
  assert(!productNavigation.some(item => item.id === 'internet'))
  for (const key of ['id', 'label', 'destination', 'icon']) {
    assert.equal(new Set(productNavigation.map(item => item[key])).size, productNavigation.length)
  }
  assert.deepEqual(productNavigation.filter(item => item.status === 'implemented').map(item => item.destination), ['Investigation','History','Settings'])
  assert(productNavigation.filter(item => item.status === 'coming-soon').every(item => item.destination.startsWith('planned:') && item.description && item.capabilities.length > 0))
  assert(investigationViews.every(route => !productNavigation.some(item => item.destination === route)))
})
