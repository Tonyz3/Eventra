"use client";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
export function WalletControl(){const {publicKey,connected}=useWallet();return <div className="wallet-control"><span className={connected?"wallet-state on":"wallet-state"}>{connected?`CONNECTED · ${publicKey?.toBase58().slice(0,4)}…${publicKey?.toBase58().slice(-4)}`:"DEVNET WALLET"}</span><WalletMultiButton /></div>}
