CREATE TABLE "SavedEvent" ("id" TEXT NOT NULL,"userId" TEXT NOT NULL,"eventId" TEXT NOT NULL,"organizationId" TEXT NOT NULL,"createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,CONSTRAINT "SavedEvent_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "SavedEvent_userId_eventId_key" ON "SavedEvent"("userId","eventId");
CREATE INDEX "SavedEvent_userId_createdAt_idx" ON "SavedEvent"("userId","createdAt");
ALTER TABLE "SavedEvent" ADD CONSTRAINT "SavedEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SavedEvent" ADD CONSTRAINT "SavedEvent_eventId_organizationId_fkey" FOREIGN KEY ("eventId","organizationId") REFERENCES "Event"("id","organizationId") ON DELETE CASCADE ON UPDATE CASCADE;
