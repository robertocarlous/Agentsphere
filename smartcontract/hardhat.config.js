require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

const PRIVATE_KEY = process.env.PRIVATE_KEY || "";
const FUJI_RPC_URL = process.env.FUJI_RPC_URL || "";

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
    solidity: {
        version: "0.8.24",
        settings: {
            optimizer: {
                enabled: true,
                runs: 200
            }
        }
    },
    networks: {
        hardhat: {},
        fuji: {
            url: FUJI_RPC_URL,
            chainId: 43113,
            accounts: PRIVATE_KEY ? [PRIVATE_KEY] : []
        }
    },
    sourcify: {
        enabled: true
    }
};
