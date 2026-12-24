import type { ObstaclePlace } from './core/motion.ts';
export interface Example { id: string; label: string; text: string; reply: string; asked: string; place?: ObstaclePlace }
export const EXAMPLES: Example[] = [
  { id: 'door', label: 'Door size only', text: "The entrance is a standard 32-inch door. The hallway is 118 cm wall to wall, and after the turn the passage is between 104 and 112 cm.", asked: 'entrance', reply: 'With the door fully open, the clear opening between the frames is 77 cm.' },
  { id: 'passage', label: 'Passage not mentioned', text: 'Entrance has 84 cm clear between the frames. The hallway is between 100 and 110 cm wide. The bedroom is just round the corner, no problem!', asked: 'exit', reply: 'The passage after the turn is 88 cm at its narrowest.' },
  { id: 'cabinet', label: 'Cabinet in the way', text: 'Clear opening at the entrance is 86 cm. The hallway is 1.2 m wide, with a shoe cabinet along the outer wall that sticks out a bit. After the turn it is 100 to 106 cm.', asked: 'obstruction', reply: 'The cabinet sticks out 31 cm from the wall.', place: { arm: 'approach', side: 'outer', start: 170, length: 80 } },
];
