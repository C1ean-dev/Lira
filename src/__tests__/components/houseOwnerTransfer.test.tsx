// @vitest-environment jsdom
import React from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createVillagePackAssets } from '../../assets/villagePackAssets'
import { FurnitureContextMenu } from '../../editor/FurnitureContextMenu'
import { HousesTab } from '../../editor/palette/tabs/HousesTab'
import { PeerManager } from '../../p2p/PeerManager'
import { PublishedRoomsService } from '../../services/publishedRoomsService'
import { useCustomAssetsStore } from '../../store/useCustomAssetsStore'
import { useGameStore } from '../../store/useGameStore'
import { useMapStore } from '../../store/useMapStore'
import { DEFAULT_HOUSE_SHELL } from '../../types/customAsset'

const game = useGameStore.getState()
const map = useMapStore.getState()
const assets = useCustomAssetsStore.getState()
const defId = 'lira_house_village_red_v1'

beforeEach(() => {
  useCustomAssetsStore.setState({ customAssets: createVillagePackAssets('./') })
  useGameStore.setState({
    roomId: 'ROOM123', isHost: false, isServerPublished: true,
    localPlayer: { ...game.localPlayer, id: 'host-peer', gameId: 'u-host', name: 'Host' },
    remotePlayers: {
      peer: { ...game.localPlayer, id: 'peer', gameId: 'u-new', name: 'Ann' },
    },
  })
  map.resetEmptyWorkspace()
  map.addFurniture({ id: 'home', defId, x: 10, y: 10 })
  map.setHouseOwner('home', { ownerId: 'u-old', ownerName: 'Ann' })
  map.setEditorOpen(true)
  map.setSelectedPlacedFurnitureId('home')
})

afterEach(() => {
  cleanup()
  useGameStore.setState(game)
  useMapStore.setState(map)
  useCustomAssetsStore.setState(assets)
  vi.restoreAllMocks()
})

it('transfers to the connected Ann by game ID and syncs the new map once', () => {
  const broadcast = vi.spyOn(PeerManager.getInstance(), 'broadcast').mockImplementation(() => {})
  const save = vi.spyOn(PublishedRoomsService.getInstance(), 'scheduleMapSave').mockImplementation(() => {})
  render(<FurnitureContextMenu />)
  expect(screen.queryByLabelText('Novo dono da casa')).toBeNull()
  act(() => useGameStore.getState().setConnectionHostId('host-peer'))
  const select = screen.getByLabelText('Novo dono da casa')
  expect(screen.getByRole('option', { name: 'Ann' }).getAttribute('value')).toBe('u-new')
  fireEvent.change(select, { target: { value: 'u-new' } })
  expect(broadcast).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Transferir casa' }))
  expect(screen.getByDisplayValue('Transferida para Ann')).toBeTruthy()
  const updated = useMapStore.getState().mapData
  expect(updated.houseInteriors!.home.ownerId).toBe('u-new')
  expect(broadcast).toHaveBeenCalledTimes(1)
  expect(broadcast).toHaveBeenCalledWith(expect.objectContaining({ type: 'MAP_SYNC', payload: { mapData: updated } }))
  expect(save).toHaveBeenCalledWith('ROOM123', updated, expect.anything())
})

it('offers only ownership transfer in the houses tab and revokes it on host change', () => {
  useGameStore.setState({ isHost: true })
  render(<HousesTab
    houses={[{ id: defId, name: 'Casa', width: 4, height: 4, houseShell: DEFAULT_HOUSE_SHELL }]}
    rootMapData={useMapStore.getState().mapData} activeHouseId={null}
    selectedFurnitureDefId="" setSelectedFurnitureDefId={vi.fn()} activeTool="select" setActiveTool={vi.fn()}
    onOpenHouseCreate={vi.fn()} onOpenHouseEdit={vi.fn()} onDeleteHouseAsset={vi.fn()} deleteCustomAsset={vi.fn()}
  />)
  fireEvent.click(screen.getByTitle('Transferir casa'))
  expect(screen.getByLabelText('Novo dono da casa')).toBeTruthy()
  expect(screen.queryByText('Nome da Casa / Interior')).toBeNull()
  expect(screen.getByTitle(/Apenas o dono/).hasAttribute('disabled')).toBe(true)
  act(() => useGameStore.getState().setConnectionHostId('peer'))
  expect(screen.queryByLabelText('Novo dono da casa')).toBeNull()
})
