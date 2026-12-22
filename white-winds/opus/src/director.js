// Order of the worlds and when each takes over (seconds of music).
import { getSea } from './worlds/sea.js';
import { makeHall } from './worlds/hall.js';
import { makeMosaic } from './worlds/mosaic.js';
import { makeGlass } from './worlds/glass.js';
import { makeBalls } from './worlds/balls.js';
import { makePlanets } from './worlds/planets.js';
import { makeChoir } from './worlds/choir.js';
export const WORLDS = [{ name: 'sea', from: 0, make: getSea }, { name: 'hall', from: 114.35, make: makeHall }, { name: 'mosaic', from: 266, make: makeMosaic }, { name: 'glass', from: 412, make: makeGlass }, { name: 'balls', from: 573.43, make: makeBalls }, { name: 'planets', from: 732.8, make: makePlanets }, { name: 'choir', from: 805.35, make: makeChoir }];
export const PARTS = [[0, 'The White Boat'], [114.35, 'Hall of the Stairs'], [266, 'Hall of the Mosaics'], [412, 'The Glass Hall'], [573.43, 'The Play of the Five Balls'], [732.8, 'The Five Planets'], [805.35, 'Canopy Choir']];
export const END = 876;
