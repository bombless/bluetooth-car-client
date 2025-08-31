const noble = require('@abandonware/noble');


/*
 * TODO: 从你的项目头文件里复制 UUID（16-bit）并替换下面两个常量，例如 '1234' 或完整 128-bit（去掉中划线小写）
 */
const SERVICE_UUID = 'ABF0'; // 例如 'abcd'（小写，无 0x）
const CHAR_UUID = 'ABF1';    // 例如 'dcba'

const TARGET_NAME = 'nimble-ble-spp-svr';
let theChar = null;
let peripheralGlobal = null;

// 用于等待 pong
let pendingPongResolve = null;
function waitPong(timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    pendingPongResolve = resolve;
    setTimeout(() => {
      pendingPongResolve = null;
      reject(new Error('pong timeout'));
    }, timeoutMs);
  });
}

noble.on('stateChange', (state) => {
  console.log('adapter state:', state);
  if (state === 'poweredOn') {
    // 扫描指定 service（如果你不确定 service uuid 可传 null）
    noble.startScanning([SERVICE_UUID], false);
    console.log('scanning...');
  } else {
    noble.stopScanning();
  }
});

noble.on('discover', async (peripheral) => {
  const name = peripheral.advertisement && peripheral.advertisement.localName;
  console.log('discovered', name, peripheral.id);
  if (name && name.indexOf(TARGET_NAME) !== -1) {
    console.log('target found, stopping scan and connecting...');
    noble.stopScanning();
    try {
      await connectAndSetup(peripheral);
      runPingLoop();
    } catch (e) {
      console.error('connect/setup failed:', e);
      process.exit(1);
    }
  }
});

async function connectAndSetup(peripheral) {
  peripheralGlobal = peripheral;
  return new Promise((resolve, reject) => {
    peripheral.connect((err) => {
      if (err) return reject(err);
      console.log('connected to', peripheral.id);

      peripheral.discoverSomeServicesAndCharacteristics(
        [SERVICE_UUID],
        [CHAR_UUID],
        (err, services, characteristics) => {
          if (err) return reject(err);
          if (!characteristics || characteristics.length === 0) {
            return reject(new Error('characteristic not found'));
          }
          theChar = characteristics[0];
          console.log('characteristic found:', theChar.uuid);

          // 监听 notifications
          theChar.on('data', (data, isNotification) => {
            const s = data.toString('utf8');
            console.log('notification received:', s);
            // 收到 ping -> 自动回 pong
            if (s === 'ping') {
              console.log('replying pong');
              theChar.write(Buffer.from('pong'), false, (err) => {
                if (err) console.error('write pong failed', err);
              });
            }
            // 如果正在等待 pong，且收到的是 pong，resolve 等待
            if (pendingPongResolve && s === 'pong') {
              pendingPongResolve();
              pendingPongResolve = null;
            }
          });

          // 订阅通知（如果 characteristic 支持）
          theChar.subscribe((err) => {
            if (err) return reject(err);
            console.log('subscribed to notifications');
            resolve();
          });
        }
      );
    });

    peripheral.once('disconnect', () => {
      console.log('peripheral disconnected');
      process.exit(0);
    });
  });
}

async function pingOnce() {
  if (!theChar) throw new Error('not connected/char missing');
  return new Promise((resolve, reject) => {
    const buf = Buffer.from('ping', 'utf8');
    theChar.write(buf, false, async (err) => {
      if (err) return reject(err);
      console.log('ping sent, waiting pong...');
      try {
        await waitPong(5000);
        console.log('got pong');
        resolve();
      } catch (e) {
        reject(e);
      }
    });
  });
}

async function runOneSecond() {
    const l_start = Buffer.from(['L'.charCodeAt(0), 1]);
    const r_start = Buffer.from(['R'.charCodeAt(0), 1]);
    const l_end = Buffer.from(['L'.charCodeAt(0), 0]);
    const r_end = Buffer.from(['R'.charCodeAt(0), 0]);
    theChar.write(l_start, true);
    theChar.write(r_start, true);
    await new Promise(r => setTimeout(r, 1000));
    theChar.write(l_end, true);
    theChar.write(r_end, true);

}

async function runPingLoop() {
  // 每 50 秒发送一个 ping，收 pong 或超时
  while (true) {
    // runOneSecond();
    try {
      await pingOnce();
    } catch (e) {
      console.warn('ping failed:', e.message || e);
    }
    await new Promise(r => setTimeout(r, 50000));
  }
}

module.exports = runOneSecond;
