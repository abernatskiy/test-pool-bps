import {assertNotNull} from '@subsquid/util-internal'
import {
    BlockHeader,
    DataHandlerContext,
    EvmBatchProcessor,
    EvmBatchProcessorFields,
    Log as _Log,
    Transaction as _Transaction,
} from '@subsquid/evm-processor'

import fs from 'fs'

//import * as factoryAbi from '../abi/factory';
import * as poolAbi from './abi/pool';
//import * as positionsAbi from '../abi/NonfungiblePositionManager';

const NETWORK_NAME = 'base';

function loadPoolsFromCsv(): string[] {
  const csvPath = './assets/base-pools.csv';
  try {
    const csvContent = fs.readFileSync(csvPath, 'utf-8');
    const lines = csvContent.split('\n');
		console.log(`Read ${lines.length-1} addresses from assets/base-pools.csv`)
    // Skip header and filter out empty lines
    return lines
      .slice(1)
      .filter((line: string) => line.trim())
      .map((line: string) => line.trim());
  } catch (error) {
    console.warn('WARNING: could not read base-pools.csv, indexing all base pools!:', error);
    return [];
  }
}

export const restrictPools = loadPoolsFromCsv()

if (restrictPools) {
  console.log(
    'Restricting indexing to pools (per BASE_INDEX_POOLS env var or otherwise assets/base-pools.csv): ',
    restrictPools
  );
}

export const processor = new EvmBatchProcessor()
  .setPortal('https://portal.sqd.dev/datasets/base-mainnet')
  .setFinalityConfirmation(75)
/*  .addLog({
    address: restrictPools,
    topic0: [
      poolAbi.events.Burn.topic,
      poolAbi.events.Mint.topic,
      poolAbi.events.Initialize.topic,
      poolAbi.events.Flash.topic,
      poolAbi.events.Collect.topic,
    ],
    transaction: true,
    transactionLogs: true,
  })*/
  .addLog({
    address: restrictPools,
    topic0: [poolAbi.events.Swap.topic],
    transaction: true,
    transactionTraces: true,
  })
  .setFields({
    transaction: {
      from: true,
      to: true,
      hash: true,
      gasUsed: true,
      gasPrice: true,
    },
    log: {
      topics: true,
      data: true,
      transaction: true,
    },
    trace: {
      type: 'call',
      callTo: true,
      callFrom: true,
      callSighash: true,
      callInput: true,
      error: true,
      transaction: true,
      // parents: true,
    },
  })
  .setBlockRange({
    from: 28942926
  });

export type Fields = EvmBatchProcessorFields<typeof processor>
export type Block = BlockHeader<Fields>
export type Log = _Log<Fields>
export type Transaction = _Transaction<Fields>
export type ProcessorContext<Store> = DataHandlerContext<Store, Fields>
