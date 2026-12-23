# Mode B questionnaire

Ask **one question per message**, in the user's language, and wait. Skip what they already
told you. Accept "I don't know" and offer the hint once; never guess for them. Do not ask for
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
- Data needed by users on LRS or ZRS with no other copy the app can use: High.
- GRS or GZRS without read access (no "RA-") and no failover plan: Medium.
- RA-GRS or RA-GZRS, but the app never reads the second endpoint: Medium.
- Database with only backups elsewhere: Medium, or High if question 10 allows only minutes.
- Zone redundancy missing, with nothing else wrong: Low.
- No alerts or no written plan: Medium. Never tested: Medium.
- Another cloud or provider: apply the same ideas (one region, single copy, untested
  recovery), say the incident itself was Azure's, and do not name that provider's settings
  unless you are sure of them.
- "I don't know": Unknown, with where to look.

Say when a finding rests only on what the person told you, which is all of them in this mode.
