export function eventLabel(command) {
  switch (command) {
    case 'claim': return 'Assigned';
    case 'create': return 'Queued';
    case 'submit': return 'Submitted code';
    case 'accept': return 'Integrated';
    case 'block': return 'Blocked';
    case 'revise': return 'Revision requested';
    case 'release': return 'Released';
    case 'report': return 'Progress';
    case 'reply': return 'Feedback';
    case 'park': return 'Parked';
    default: return 'Updated';
  }
}
