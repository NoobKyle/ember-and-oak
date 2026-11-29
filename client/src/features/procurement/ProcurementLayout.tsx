import { Outlet } from 'react-router';
import { ProcurementTabs } from './components/common';

/** Procurement module frame: sub-navigation plus the active page. */
export function ProcurementLayout() {
  return (
    <>
      <ProcurementTabs />
      <Outlet />
    </>
  );
}
