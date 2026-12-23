# Mode B questionnaire

Ask **one question per message**, in the user's language, and wait. Skip what they already
told you. Accept "I don't know", offer the hint once if the question has one (otherwise
suggest asking whoever set the app up) and move on; never guess for them. Do not ask for
keys, passwords or connection strings, and if one is pasted, do not repeat it and tell them to
rotate it.

1. **What does your app do, and what must keep working if something fails?** (for example,
   people logging in, paying, seeing their files)
2. **Where does it run?** A region is the part of the world whose datacenters host it, such as
   "East US" or "Brazil South". Is it in one, or more than one?
   *Hint: in the Azure portal, open a resource and look at "Location".*
3. **Where does it keep files, images, backups or other stored data?** (an Azure storage
   account, another storage service, the server's own disk)
4. **Is that storage copied anywhere else?** For Azure, the storage account shows
   "Redundancy": LRS, ZRS, GRS, RA-GRS, GZRS or RA-GZRS. *Hint: storage account, then
   "Redundancy" or "Overview" in the portal.*
5. **What database do you use, and is there a copy of it in another region?** A backup you
   would have to restore is different from a copy that is already running.
   *Hint for Azure Database for PostgreSQL: the setting is called "geo-redundant backup" and
   [can only be chosen when the server is created](https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-backup-restore),
   so whoever created it may know.*
6. **Which of these does your app use?** Virtual machines, App Service (web apps), Kubernetes,
   Functions or Logic Apps, Key Vault (stored secrets), Container Registry (app images),
   queues or event services, search, monitoring and logs. *Hint: in the portal, "All
   resources" lists them.*
7. **If that region stopped responding right now, what would happen?** Would the app stop,
   keep working in part, or switch somewhere else by itself?
8. **How would you find out, and where would you read what to do?** (alerts, a status page, a
   written plan that does not live only in the affected region)
9. **Have you ever tested restoring a backup or moving to another region?**
10. **How long can the app be down, and how much recent data could you afford to lose?**

## Turning answers into findings

- One region and no plan for another: High (whole app).
- Downtime or data loss they can accept (question 10) shorter than what restoring or
  rebuilding would plausibly take: raise the affected rows to High. With no tested restore,
  nobody knows that time.
- Data needed by users on LRS or ZRS with no other copy the app can use: High.
- GRS or GZRS without read access (no "RA-") and no failover plan: Medium.
- RA-GRS or RA-GZRS, but the app never reads the second endpoint: Medium. Even when it does,
  uploads and writes still fail, since that copy is read-only.
- Database with no copy or backup outside its region: High.
- Database with only backups elsewhere: Medium (High under the question 10 rule above).
- Database where they do not know whether anything leaves the region: Unknown, and say it
  could be High. A backup is not a running copy. For PostgreSQL, geo-redundant backup cannot
  be switched on later, so fixing it can mean moving to a new server.
- App or compute (App Service, virtual machines, Kubernetes, Functions, Logic Apps) in one
  region: cover it in the whole-app row. The change is a tested way to run it in a second one.
- Key Vault: check that the app can start and get its secrets if the region or the vault is
  unavailable. Vaults in most paired regions are
  [replicated by Microsoft](https://learn.microsoft.com/azure/reliability/reliability-key-vault)
  and become read-only after a failover, which Microsoft decides and may take hours. Brazil
  South, Brazil Southeast, West US 3 and unpaired regions are not replicated. Unknown until
  checked.
- Queues, events, search, container registry: in one region, say what stops working without
  them. Medium, or High if the main function needs them.
- Login, payment or other outside providers named in question 1: not checked here, so say it.
- Zone redundancy missing, with nothing else wrong: Low.
- No alerts or no written plan: Medium. Never tested: Medium.
- Another cloud or provider: apply the same ideas (one region, single copy, untested
  recovery), say the incident itself was Azure's, and do not name that provider's settings
  unless you are sure of them.
- "I don't know": Unknown, with where to look.

Say when a finding rests only on what the person told you, which is all of them in this mode.
