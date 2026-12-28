// solc 0.8.38 as published, unchanged (GPL-3.0, https://github.com/ethereum/solidity). Loaded by the first comparison.
importScripts('soljson.js')
const compile = Module.cwrap('solidity_compile', 'string', ['string', 'number', 'number'])
onmessage = ({ data }) => { const t = performance.now(), output = compile(data, 0, 0); postMessage({ output, ms: performance.now() - t }) }
