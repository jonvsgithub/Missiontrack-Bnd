import { User } from './src/models';
import sequelize from './src/config/database';

async function main() {
    try {
        await sequelize.authenticate();
        const user = await User.findOne({ where: { role: 'employee' } });
        console.log('TEST_USER:', user ? user.email : 'NONE');
        process.exit(0);
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
}
main();
