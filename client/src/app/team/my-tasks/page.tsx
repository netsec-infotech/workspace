import { redirect } from 'next/navigation';

export default function TeamMyTasksRedirect() {
  redirect('/tasks?scope=mine&view=list');
}
