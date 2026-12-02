const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { test, before, after, beforeEach } = require("node:test");
const fs = require("node:fs");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ALICE_UID = "alice_uid_123";
const BOB_UID = "bob_uid_456";

const [emulatorHost, emulatorPortStr] = (
  process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085"
).split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

function validUserPayload(ownerId, overrides = {}) {
  const now = new Date(Date.now() - 2000);
  return {
    ownerId,
    fullName: "Nadia Rahman",
    email: "nadia@userhub.dev",
    role: "EDITOR",
    status: "ACTIVE",
    department: "Product Design",
    phone: "+1 555-0142",
    notes: "Lead designer for mobile responsiveness",
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: emulatorHost,
      port: emulatorPort,
    },
  });
});

after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

beforeEach(async () => {
  if (testEnv) {
    await testEnv.clearFirestore();
  }
});

test("Unauthenticated client: denied all reads and writes", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  const colRef = unauthDb.collection("users").doc(ALICE_UID).collection("directory_users");

  await assertFails(colRef.get());
  await assertFails(colRef.doc("member_1").get());
  await assertFails(colRef.doc("member_1").set(validUserPayload(ALICE_UID)));
});

test("Authenticated owner: valid create, list, get, partial updates, and delete succeed", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const colRef = aliceDb.collection("users").doc(ALICE_UID).collection("directory_users");
  const docRef = colRef.doc("member_1");

  // 1. Create mirroring exact Kotlin payload (no @DocumentId `id` field)
  await assertSucceeds(docRef.set(validUserPayload(ALICE_UID)));

  // 2. Get and List matching Kotlin repository query
  await assertSucceeds(docRef.get());
  await assertSucceeds(colRef.orderBy("createdAt", "desc").get());

  // 3. Partial status toggle
  await assertSucceeds(
    docRef.update({
      status: "SUSPENDED",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // 4. Partial role change
  await assertSucceeds(
    docRef.update({
      role: "ADMIN",
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // 5. Full editable fields update preserving immutable ownerId and createdAt
  await assertSucceeds(
    docRef.update({
      fullName: "Nadia K. Rahman",
      email: "nadia.k@userhub.dev",
      role: "MEMBER",
      status: "ACTIVE",
      department: "",
      phone: "",
      notes: "Updated team assignment",
      updatedAt: new Date(Date.now() - 200),
    })
  );

  // 6. Delete
  await assertSucceeds(docRef.delete());
});

test("Cross-user isolation: Bob cannot read, list, create, update, or delete Alice's directory", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await context
      .firestore()
      .collection("users")
      .doc(ALICE_UID)
      .collection("directory_users")
      .doc("member_1")
      .set(validUserPayload(ALICE_UID));
  });

  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const aliceCol = bobDb.collection("users").doc(ALICE_UID).collection("directory_users");

  await assertFails(aliceCol.get());
  await assertFails(aliceCol.doc("member_1").get());
  await assertFails(aliceCol.doc("member_2").set(validUserPayload(BOB_UID)));
  await assertFails(
    aliceCol.doc("member_1").update({
      status: "SUSPENDED",
      updatedAt: new Date(Date.now() - 500),
    })
  );
  await assertFails(aliceCol.doc("member_1").delete());
});

test("Validation & anti-tampering: reject @DocumentId id, spoofed ownerId, invalid enum/email, future timestamp, and immutable edits", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const colRef = aliceDb.collection("users").doc(ALICE_UID).collection("directory_users");

  // Extra @DocumentId `id` key forbidden
  await assertFails(colRef.doc("m_id").set(validUserPayload(ALICE_UID, { id: "m_id" })));

  // Spoofed ownerId forbidden
  await assertFails(colRef.doc("m_spoof").set(validUserPayload(BOB_UID)));

  // Invalid role / status / email / oversized name / future timestamp
  await assertFails(colRef.doc("m_role").set(validUserPayload(ALICE_UID, { role: "SUPERUSER" })));
  await assertFails(colRef.doc("m_status").set(validUserPayload(ALICE_UID, { status: "DELETED" })));
  await assertFails(colRef.doc("m_email").set(validUserPayload(ALICE_UID, { email: "not-an-email" })));
  await assertFails(colRef.doc("m_short").set(validUserPayload(ALICE_UID, { fullName: "A" })));
  await assertFails(
    colRef.doc("m_future").set(
      validUserPayload(ALICE_UID, {
        createdAt: new Date(Date.now() + 60000),
        updatedAt: new Date(Date.now() + 60000),
      })
    )
  );

  // Seed valid doc for update checks
  await assertSucceeds(colRef.doc("m_edit").set(validUserPayload(ALICE_UID)));

  // Cannot mutate createdAt or ownerId
  await assertFails(
    colRef.doc("m_edit").update({
      createdAt: new Date(Date.now() - 500),
      updatedAt: new Date(Date.now() - 500),
    })
  );
  await assertFails(
    colRef.doc("m_edit").update({
      ownerId: BOB_UID,
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Cannot inject ghost field
  await assertFails(
    colRef.doc("m_edit").update({
      isVerified: true,
      updatedAt: new Date(Date.now() - 500),
    })
  );
});
