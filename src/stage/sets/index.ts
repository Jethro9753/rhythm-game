import type { Set } from '../set'
import type { Stage } from '../stage'
import { S01 } from './s01'
import { S02 } from './s02'
import { S03 } from './s03'
import { S04 } from './s04'
import { S05 } from './s05'
import { S06 } from './s06'
import { S07 } from './s07'
import { S08 } from './s08'
import { S09 } from './s09'
import { S10 } from './s10'
import { S11 } from './s11'
import { S12 } from './s12'
import { S13 } from './s13'
import { S14 } from './s14'

/** 按歌的序号排 */
export const SETS: (new (st: Stage) => Set)[] = [S01, S02, S03, S04, S05, S06, S07, S08, S09, S10, S11, S12, S13, S14]
