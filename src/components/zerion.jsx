import React, {useState} from 'react'
import Select from '@material-ui/core/Select';
import Button from '@material-ui/core/Button';
import MenuItem from '@material-ui/core/MenuItem';
import Divider from '@material-ui/core/Divider';
import FormControl from '@material-ui/core/FormControl';
import InputLabel from '@material-ui/core/InputLabel';
import { ZERION_API_KEY, hasZerionKey } from '../config';

// Zerion API explorer.
//
// Zapper's API (which this component used to call) was shut down on 3 August
// 2026. Zerion is the vendor Zapper pointed API customers at, and exposes the
// same shape of data: token positions, portfolio value, DeFi positions.
//
// Auth is HTTP Basic with the key as username and an empty password.
// Docs: https://developers.zerion.io/reference

const positions = [
  {name:'portfolio', path:(a)=>`/wallets/${a}/portfolio/?currency=usd`},
  {name:'token positions', path:(a)=>`/wallets/${a}/positions/?currency=usd&filter[positions]=only_simple`},
  {name:'DeFi positions', path:(a)=>`/wallets/${a}/positions/?currency=usd&filter[positions]=only_complex`},
  {name:'transaction history', path:(a)=>`/wallets/${a}/transactions/?currency=usd`},
]

export default function ZerionComponent(props) {
  const [addresses, setAddresses] = useState(props.address || '')
  const [optionSelected, setOptionSelected] = useState(positions[0])
  const [loading, setLoading] = useState(false)

  async function makerZerionCall(){
    if (!hasZerionKey) {
      console.warn('[ethtarium] Zerion API key not configured (VITE_ZERION_API_KEY)')
      return
    }
    if (!addresses) return
    setLoading(true)
    try {
      const res = await fetch('https://api.zerion.io/v1' + optionSelected.path(addresses), {
        headers: {
          Authorization: `Basic ${btoa(`${ZERION_API_KEY}:`)}`,
          accept: 'application/json',
        },
      })
      const data = await res.json()
      props.onDataFetched(data)
    } catch (e) {
      props.onDataFetched({error: String(e)})
    }
    setLoading(false)
  }

  return (
    <div style={{marginTop:'30px'}}>
      <FormControl>
        <InputLabel style={{color:'white'}}>Select API call</InputLabel>
        <Select
          style = {{minWidth: 120, backgroundColor:'#ccc'}}
          onChange={(e)=>{ setOptionSelected(positions.find(p=>p.name === e.target.value)) }}
          value={optionSelected.name}
          >
          {positions.map(element => (
            <MenuItem value={element.name} key={element.name}>{element.name}</MenuItem>
          ))}
        </Select><br />
      </FormControl><br />
      <FormControl>
        <InputLabel style={{color:'white'}}>Address</InputLabel>
        <input
          style={{minWidth: 300, backgroundColor:'#ccc', padding: 4}}
          value={addresses}
          onChange={(e)=>setAddresses(e.target.value)}
        />
      </FormControl><br /><br />
      <Button onClick={makerZerionCall} style={{backgroundColor:'#e000ca', color:'#0c002e', fontWeight:'bold'}}>Call!</Button>
      <Divider />
      {loading ? 'Loading data!' : null}
      {!hasZerionKey ? <p style={{color:'white'}}>Set VITE_ZERION_API_KEY to enable lookups.</p> : null}
    </div>
  )
}
