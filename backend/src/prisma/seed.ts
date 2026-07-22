import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const password = await bcrypt.hash('Password123!', 10);

  const roles: { name: string; email: string; role: 'ADMIN' | 'SALES' | 'WAREHOUSE' | 'ACCOUNTS' }[] = [
    { name: 'Admin User', email: 'admin@erp.test', role: 'ADMIN' },
    { name: 'Sales User', email: 'sales@erp.test', role: 'SALES' },
    { name: 'Warehouse User', email: 'warehouse@erp.test', role: 'WAREHOUSE' },
    { name: 'Accounts User', email: 'accounts@erp.test', role: 'ACCOUNTS' },
  ];

  for (const r of roles) {
    await prisma.user.upsert({
      where: { email: r.email },
      update: {},
      create: { name: r.name, email: r.email, password, role: r.role },
    });
  }
  console.log('Seeded users for all 4 roles (password: Password123!)');

  const admin = await prisma.user.findUnique({ where: { email: 'admin@erp.test' } });

  const customer = await prisma.customer.upsert({
    where: { id: '00000000-0000-0000-0000-000000000001' },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000001',
      name: 'Ramesh Traders',
      mobile: '9876543210',
      email: 'ramesh@traders.test',
      businessName: 'Ramesh Traders Pvt Ltd',
      customerType: 'WHOLESALE',
      status: 'ACTIVE',
      address: 'MG Road, Hyderabad',
      createdById: admin?.id,
    },
  });

  const product = await prisma.product.upsert({
    where: { sku: 'SKU-0001' },
    update: {},
    create: {
      name: 'Steel Rod 12mm',
      sku: 'SKU-0001',
      category: 'Construction',
      unitPrice: 450.5,
      currentStock: 200,
      minStock: 20,
      location: 'Warehouse A',
    },
  });

  console.log('Seeded sample customer:', customer.name);
  console.log('Seeded sample product:', product.name);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
