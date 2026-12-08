async function testFullAuthFlow() {
  console.log('--- Step 1: Login ---');
  const loginRes = await fetch('http://localhost:3000/api/admin/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: 'superadmin@platform.com',
      password: 'Admin@123456',
    }),
  });

  const loginData = await loginRes.json();
  console.log('Login Status Code:', loginRes.status);
  console.log('Login Response:', loginData);

  if (!loginData.adminId) {
    console.error('Login failed! Admin ID not returned.');
    return;
  }

  console.log('\n--- Step 2: MFA Verification ---');
  const mfaRes = await fetch('http://localhost:3000/api/admin/auth/mfa', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      adminId: loginData.adminId,
      mfaCode: '123456',
    }),
  });

  const mfaData = await mfaRes.json();
  const cookies = mfaRes.headers.get('set-cookie');
  console.log('MFA Status Code:', mfaRes.status);
  console.log('MFA Response:', mfaData);
  console.log('Set-Cookie Header present:', !!cookies);
}

testFullAuthFlow();
