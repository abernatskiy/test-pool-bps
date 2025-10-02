import { ADDRESS_MAP } from '../utils/constants';
import { assertNotNull } from '@subsquid/util-internal';
import * as fs from 'fs';
import * as path from 'path';

import {
  BlockHeader,
  DataHandlerContext,
  EvmBatchProcessor,
  EvmBatchProcessorFields,
  Log as _Log,
  Transaction as _Transaction,
} from '@subsquid/evm-processor';

import * as factoryAbi from '../abi/factory';
import * as poolAbi from '../abi/pool';
import * as positionsAbi from '../abi/NonfungiblePositionManager';

const NETWORK_NAME = 'base';

let endBlock = undefined;
if (process.env.SQUID_ENV == 'development') {
  // want a semi-coherent dataset but smaller for dev
  endBlock = ADDRESS_MAP[NETWORK_NAME].factoryDeployedAt + 1_000_000;
}

function loadPoolsFromCsv(): string[] {
  const csvPath = path.join(__dirname, '../../assets/restrictions/base-pools.csv');
  try {
    const csvContent = fs.readFileSync(csvPath, 'utf-8');
    const lines = csvContent.split('\n');
    // Skip header and filter out empty lines
    return lines
      .slice(1)
      .filter((line) => line.trim())
      .map((line) => line.trim());
  } catch (error) {
    console.warn('WARNING: could not read base-pools.csv, indexing all base pools!:', error);
    return [];
  }
}

export const restrictPools = process.env.BASE_INDEX_POOLS
  ? process.env.BASE_INDEX_POOLS.split(',')
  : loadPoolsFromCsv().length > 0
    ? loadPoolsFromCsv()
    : undefined;
export const restrictPositionIds = process.env.BASE_INDEX_POSITION_IDS
  ? process.env.BASE_INDEX_POSITION_IDS.split(',')
  : undefined;
export const startBlock = process.env.BASE_INDEX_FROM_BLOCK
  ? Number(process.env.BASE_INDEX_FROM_BLOCK)
  : ADDRESS_MAP[NETWORK_NAME].factoryDeployedAt;

if (restrictPools) {
  // eslint-disable-next-line no-console
  console.log(
    'Restricting indexing to pools (per BASE_INDEX_POOLS env var or otherwise assets/base-pools.csv): ',
    restrictPools
  );
}

if (restrictPositionIds) {
  // eslint-disable-next-line no-console
  console.log('Restricting indexing to position IDs (per BASE_INDEX_POSITION_IDS env var): ', restrictPositionIds);
}

export const processor = new EvmBatchProcessor()
  // .setGateway('https://v2.archive.subsquid.io/network/base-mainnet')
  .setPortal('https://portal.sqd.dev/datasets/base-mainnet')
  // .setRpcEndpoint({
  //   url: assertNotNull(process.env.RPC_BASE_HTTP, 'Required env variable RPC_BASE_HTTP is missing'),
  //   maxBatchCallSize: 100,
  //   requestTimeout: 60_000,
  //   rateLimit: 125,
  // })
  .setFinalityConfirmation(75)
  .addLog({
    address: [ADDRESS_MAP[NETWORK_NAME].factory],
    topic0: [factoryAbi.events.PoolCreated.topic],
    transaction: true,
  })
  .addLog({
    //...(restrictPools && { address: [...restrictPools, ADDRESS_MAP[NETWORK_NAME].usdcPool.address] }),
    topic0: [
      poolAbi.events.Burn.topic,
      poolAbi.events.Mint.topic,
      poolAbi.events.Initialize.topic,
      poolAbi.events.Flash.topic,
      poolAbi.events.Collect.topic,
    ],
    transaction: true,
    transactionLogs: true,
  })
  .addLog({
    //...(restrictPools && { address: [...restrictPools, ADDRESS_MAP[NETWORK_NAME].usdcPool.address] }),
    topic0: [poolAbi.events.Swap.topic],
    // range: { from: poolsMetadata.height + 1 },
    transaction: true,
    transactionTraces: true,
  })
  .addLog({
    address: [ADDRESS_MAP[NETWORK_NAME].positions],
    topic0: [positionsAbi.events.Transfer.topic],
    ...(restrictPositionIds && { topic3: restrictPositionIds }),
    transaction: true,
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
    from: 28942926, //ADDRESS_MAP[NETWORK_NAME].factoryDeployedAt,
    ...(endBlock && { to: endBlock }),
  });

export type Fields = EvmBatchProcessorFields<typeof processor>;
export type Block = BlockHeader<Fields>;
export type Log = _Log<Fields>;
export type Transaction = _Transaction<Fields>;
export type ProcessorContext<Store> = DataHandlerContext<Store, Fields>;
