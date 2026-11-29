import { Outlet } from 'react-router';
import { InventoryTabs } from './components/common';

/** Inventory & assets module frame: sub-navigation plus the active page. */
export function InventoryLayout() {
  return (
    <>
      <InventoryTabs />
      <Outlet />
    </>
  );
}
