const axios = require('axios');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const querystring = require('querystring');
const _ = require('lodash');
const cron = require('node-cron');

const { messageHandler } = require('./telegram');
const config = require('./config');

const accessKey = _.get(config, 'bithumb.access_key');
const secretKey = _.get(config, 'bithumb.secret_key');
const buyAmount = _.get(config, 'buyAmount');

const apiUrl = 'https:/api.bithumb.com'

async function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function getAccounts() {
    try {
        const payload = {
            access_key: accessKey,
            nonce: uuidv4(),
            timestamp: Date.now()
        };

        const jwtToken = jwt.sign(payload, secretKey)
        const authorizationToken = `Bearer ${jwtToken}`

        const config = {
            headers: {
                Authorization: authorizationToken
            }
        }

        const response = await axios.get(apiUrl + '/v1/accounts', config);

        // console.dir(response.data, { depth: null });
        return response.data;
    } catch (error) {
        console.dir(`계정 정보 획득 실패: ${error}`);
    }
}

async function setOrders() {
    try {
        // Set API parameters
        const requestBody = {
            market: 'KRW-BTC',
            side: 'bid',
            price: buyAmount,
            ord_type: 'price'
        }

        // Generate access token
        const query = querystring.encode(requestBody)
        const alg = 'SHA512'
        const hash = crypto.createHash(alg)
        const queryHash = hash.update(query, 'utf-8').digest('hex')
        const payload = {
            access_key: accessKey,
            nonce: uuidv4(),
            timestamp: Date.now(),
            query_hash: queryHash,
            query_hash_alg: alg
        }
        const jwtToken = jwt.sign(payload, secretKey)
        const config = {
            headers: {
                Authorization: `Bearer ${jwtToken}`,
                'Content-Type': 'application/json'
            }
        }

        const response = await axios.post(apiUrl + '/v1/orders', requestBody, config);

        // console.dir(response.data, { depth: null });
        return response.data;
    } catch (error) {
        console.dir(`주문 실패: ${error}`);
    }
}

async function getTokenPrice(ticker) {
    const options = { method: 'GET', headers: { accept: 'application/json' } };

    const response = await axios.get(`https://api.bithumb.com/v1/ticker?markets=KRW-${ticker}`, options);

    return response.data;
}

async function main() {
    // let orderResult = await setOrders();
    // console.dir(orderResult, { depth: null });
    // await messageHandler(`BTC 주문 완료: ${buyAmount}원`);
    // await sleep(5000);

    let accounts = await getAccounts();

    const btcBalance = _.find(accounts, { currency: 'BTC' }).balance
    const krwBalance = _.find(accounts, { currency: 'KRW' }).balance

    let price = await getTokenPrice('BTC');
    const openingPrice = _.get(price[0], 'opening_price');

    const btcPrice = Math.round(parseFloat(btcBalance) * parseFloat(openingPrice));
    const krwPrice = Math.round(parseFloat(krwBalance)) + Math.round(btcPrice);


    console.log(`BTC 가치: ${btcPrice}`);
    console.log(`KRW 잔고: ${Math.round(krwPrice)}`);
    console.log(`BTC 잔고: ${btcBalance}`);
    console.log(`총 자산: ${krwPrice}`);

    await messageHandler(`BTC 가치: ${btcPrice}원\nKRW 잔고: ${krwBalance}원\nBTC 잔고: ${btcBalance}BTC\n총 자산: ${krwPrice}원`);
}

// Schedule the main function to run every day at 00:05
cron.schedule('5 0 * * *', async () => {
    await main();
});
