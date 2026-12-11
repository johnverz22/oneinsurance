#!/usr/bin/env node
/**
 * Headless test runner for travel insurance issuance flow.
 * 
 * Tests Malayan (MIC) and OONA from compare-quote → full-quote.
 * 
 * Usage:
 *   chmod +x test-issuance-flow.mjs
 *   ./test-issuance-flow.mjs [--carrier=MIC|OONA|ALL]
 * 
 * The script will:
 * 1. Start the Next.js dev server on port 3000
 * 2. Init compare-quote with test trip data
 * 3. Poll for results
 * 4. Filter for the specified carrier(s)
 * 5. Generate full-quote for each plan and log the response
 * 6. Display payment URLs for manual testing
 * 
 * After payment, you can manually test issuance in the browser.
 */

import { spawn } from 'child_process'
import http from 'http'

const BASE_URL = 'http://localhost:3000'
const POLL_INTERVAL_MS = 2000
const MAX_POLL_ATTEMPTS = 30

// ── CLI args ──────────────────────────────────────────────────────────────────
const args = process.argv.slice(2)
const carrierArg = args.find(a => a.startsWith('--carrier='))?.split('=')[1]?.toUpperCase() || 'ALL'
const CARRIERS_TO_TEST = carrierArg === 'ALL' ? ['MIC', 'OONA'] : [carrierArg]

console.log('\n🚀 Travel Insurance Issuance Flow Test')
console.log('═'.repeat(60))
console.log(`Testing carriers: ${CARRIERS_TO_TEST.join(', ')}\n`)

// ── Sample trip data ──────────────────────────────────────────────────────────
// 30 days from now for a 7-day trip to Japan
const departureDateMs = Date.now() + 30 * 86400000
const returnDateMs = departureDateMs + 7 * 86400000

const AGENT_CODE = 'ckO6uNx2O6'  // from the reported transaction

const SAMPLE_TRIP = {
  origin_country: 'PH',  // 2-letter code
  destination_countries: ['JP'],  // 2-letter codes
  departure_date: new Date(departureDateMs).toISOString().split('T')[0],
  return_date: new Date(returnDateMs).toISOString().split('T')[0],
  traveler_count: 1,  // Required
  principal_date_of_birth: '1990-01-15',  // Required
  slug: 'travel-insurance',  // Required
  agent_code: AGENT_CODE,
}

console.log(`Agent: ${AGENT_CODE}`)
console.log(`Trip: ${SAMPLE_TRIP.departure_date} → ${SAMPLE_TRIP.return_date} (7 days)`)
console.log(`Destination: Japan\n`)

const SAMPLE_TRAVELLER = {
  is_principal_applicant: true,
  first_name: 'Juan',
  middle_name: 'Santos',
  last_name: 'Dela Cruz',
  suffix: 'No Suffix',
  gender: 'male',
  date_of_birth: '1990-01-15',
  email: 'juan.delacruz+test@oneinsurance.shop',
  mobile: '9171234567',
  id_type: 'PAS',
  id_number: 'P123456789',
  address: {
    line1: '123 Test St',
    city: 'Manila',
    province: 'Metro Manila',
    postal_code: '1000',
    country: 'PH',
  },
  is_data_sharing_consent: true,
}

// ── HTTP helpers ──────────────────────────────────────────────────────────────
async function request(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL)
    const options = {
      method,
      headers: {
        'Content-Type': 'application/json',
      },
    }

    const req = http.request(url, options, (res) => {
      let data = ''
      res.on('data', chunk => data += chunk)
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data)
          resolve({ status: res.statusCode, data: parsed })
        } catch {
          resolve({ status: res.statusCode, data: data })
        }
      })
    })

    req.on('error', reject)
    if (body) req.write(JSON.stringify(body))
    req.end()
  })
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

// ── Wait for server ───────────────────────────────────────────────────────────
async function waitForServer(maxAttempts = 60) {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      // Test an actual API route to ensure the app is fully built
      const res = await request('GET', '/')
      if (res.status === 200 || res.status === 404 || res.status === 307) {
        // Wait a bit more for the API routes to be ready after the main app loads
        await sleep(2000)
        console.log('\n✅ Server is ready\n')
        return true
      }
    } catch {
      // Server not ready yet
    }
    if (i === 0) process.stdout.write('⏳ Waiting for server.')
    else if (i % 5 === 0) process.stdout.write('\n   ')
    else process.stdout.write('.')
    await sleep(1000)
  }
  console.log('\n❌ Server did not start in time')
  return false
}

// ── Main flow ─────────────────────────────────────────────────────────────────
async function main() {
  // 1. Start Next.js production server (build already exists)
  console.log('Starting Next.js server...')
  const server = spawn('npx', ['next', 'start', '--port', '3000'], {
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: false,
  })

  // Log server output for debugging
  let serverReady = false
  server.stdout.on('data', (data) => {
    const lines = data.toString().split('\n').filter(l => l.trim())
    lines.forEach(line => {
      if (line.includes('Ready') || line.includes('Local:')) {
        serverReady = true
      }
      if (line.includes('Ready') || line.includes('compiled') || line.includes('error') || line.includes('Local:')) {
        console.log(`[dev] ${line}`)
      }
    })
  })
  server.stderr.on('data', (data) => {
    const str = data.toString()
    if (str.includes('error') || str.includes('Error')) {
      console.error(`[dev error] ${str}`)
    }
  })

  // Wait for server to be ready
  const ready = await waitForServer()
  if (!ready) {
    server.kill()
    process.exit(1)
  }

  try {
    // 2. Init compare-quote
    console.log('📋 Step 1: Initiating compare-quote...')
    console.log('Request body:', JSON.stringify(SAMPLE_TRIP, null, 2))
    
    const initRes = await request('POST', '/api/travel-insurance/init-compare', SAMPLE_TRIP)
    console.log(`Status: ${initRes.status}`)
    
    if (initRes.status !== 202 && initRes.status !== 200) {
      console.error('❌ Init failed:')
      console.error(JSON.stringify(initRes.data, null, 2))
      return
    }

    const clientRequestId = initRes.data.data?.client_request_id || initRes.data.client_request_id
    if (!clientRequestId) {
      console.error('❌ No client request ID returned')
      console.error(JSON.stringify(initRes.data, null, 2))
      return
    }
    console.log(`✅ Client Request ID: ${clientRequestId}\n`)

    // 3. Poll for results
    console.log('📋 Step 2: Polling for compare-quote results...')
    let compareResult = null
    for (let i = 0; i < MAX_POLL_ATTEMPTS; i++) {
      await sleep(POLL_INTERVAL_MS)
      const pollRes = await request('GET', `/api/travel-insurance/compare-quote?id=${clientRequestId}`)
      
      if (pollRes.status === 200) {
        compareResult = pollRes.data
        console.log(`✅ Results ready after ${(i + 1) * POLL_INTERVAL_MS / 1000}s\n`)
        break
      } else if (pollRes.status === 202) {
        process.stdout.write('.')
      } else {
        console.error(`\n❌ Poll failed with status ${pollRes.status}:`)
        console.error(JSON.stringify(pollRes.data, null, 2))
        return
      }
    }

    if (!compareResult) {
      console.error('❌ Compare-quote timed out')
      return
    }

    // 4. Filter plans
    const allPlans = compareResult.data?.flatMap(carrier => 
      carrier.Plans?.map(plan => ({
        carrierCode: carrier.CarrierCode,
        insurerCode: carrier.InsurerCode,
        planCode: plan.CarrierPlanCode,
        planName: plan.CarrierPlanDesc,
        productCode: plan.CarrierProductCode,
        premium: plan.DuePremium,
        plan: plan,
      })) || []
    ) || []

    const filteredPlans = allPlans.filter(p => 
      CARRIERS_TO_TEST.includes(p.insurerCode)
    )

    console.log(`📊 Found ${allPlans.length} total plans, ${filteredPlans.length} matching filter:\n`)
    filteredPlans.forEach((p, i) => {
      console.log(`${i + 1}. [${p.insurerCode}] ${p.planName} - PHP ${p.premium}`)
    })
    console.log()

    if (filteredPlans.length === 0) {
      console.log('⚠️  No plans found for the specified carriers.')
      console.log('Available carriers:')
      const uniqueInsurers = [...new Set(allPlans.map(p => p.insurerCode))]
      uniqueInsurers.forEach(code => console.log(`  - ${code}`))
      return
    }

    // 5. Test full-quote for each plan
    console.log('📋 Step 3: Generating full quotes...\n')
    const proposals = []

    for (const planItem of filteredPlans) {
      console.log(`\n${'─'.repeat(60)}`)
      console.log(`Testing: [${planItem.insurerCode}] ${planItem.planName}`)
      console.log('─'.repeat(60))

      const fullQuoteRequest = {
        client_request_id: clientRequestId,
        agent_code: AGENT_CODE,
        insurer_code: planItem.insurerCode,
        product_code: planItem.productCode,
        plan_code: planItem.planCode,
        travellers: [SAMPLE_TRAVELLER],
        custom_field: {
          plan_name: planItem.planName,
        },
      }

      console.log('📤 Sending full-quote request...')
      console.log('Request payload:')
      console.log(JSON.stringify(fullQuoteRequest, null, 2))
      
      const fullQuoteRes = await request('POST', '/api/travel-insurance/full-quote', fullQuoteRequest)
      
      console.log(`\n📥 Response status: ${fullQuoteRes.status}`)
      console.log('Response body:')
      console.log(JSON.stringify(fullQuoteRes.data, null, 2))
      
      if (fullQuoteRes.status !== 201 && fullQuoteRes.status !== 200) {
        console.error('\n❌ Full-quote failed')
        continue
      }

      const proposalNo = fullQuoteRes.data?.data?.proposal_number
      if (!proposalNo) {
        console.error('\n❌ No proposal number in response')
        continue
      }

      console.log(`\n✅ Proposal created: ${proposalNo}`)
      
      proposals.push({
        insurerCode: planItem.insurerCode,
        planName: planItem.planName,
        proposalNo,
        premium: planItem.premium,
      })
    }

    if (proposals.length === 0) {
      console.log('\n❌ No proposals were successfully created')
      return
    }

    // 6. Display payment instructions
    console.log('\n' + '═'.repeat(60))
    console.log('💳 PAYMENT URLs')
    console.log('═'.repeat(60))
    console.log('\nProposals created successfully.\n')
    
    proposals.forEach((prop, i) => {
      const paymentUrl = `${BASE_URL}/${AGENT_CODE}/travel-insurance/payment?proposal=${prop.proposalNo}`
      console.log(`${i + 1}. [${prop.insurerCode}] ${prop.planName}`)
      console.log(`   Proposal: ${prop.proposalNo}`)
      console.log(`   Premium: PHP ${prop.premium}`)
      console.log(`   Payment URL: ${paymentUrl}`)
      console.log()
    })

    console.log('📝 Next steps:')
    console.log('1. Open the payment URL(s) in your browser')
    console.log('2. Complete the payment')
    console.log('3. Watch the issuance page behavior')
    console.log('4. Check the browser console and network tab for errors\n')

    console.log('Press Ctrl+C to stop the server\n')

    // Keep alive
    await new Promise(() => {})

  } catch (error) {
    console.error('\n❌ Error:', error.message)
    console.error(error.stack)
  } finally {
    console.log('\n\n🛑 Shutting down...')
    server.kill()
    process.exit(0)
  }
}

// Handle Ctrl+C
process.on('SIGINT', () => {
  console.log('\n\n👋 Interrupted by user')
  process.exit(0)
})

main().catch(err => {
  console.error('Fatal error:', err)
  process.exit(1)
})
