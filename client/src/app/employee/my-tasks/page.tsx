import { redirect } from 'next/navigation';

export default function EmployeeMyTasksRedirect() {
  redirect('/tasks?scope=mine&view=list');
}
