import { Outlet } from 'react-router';
import { HrTabs } from './components/common';

/** HR module frame: sub-navigation plus the active page. */
export function HrLayout() {
  return (
    <>
      <HrTabs />
      <Outlet />
    </>
  );
}
