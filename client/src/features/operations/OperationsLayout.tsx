import { Outlet } from 'react-router';
import { OperationsTabs } from './components/common';

/** Operations module frame: sub-navigation plus the active page. */
export function OperationsLayout() {
  return (
    <>
      <OperationsTabs />
      <Outlet />
    </>
  );
}
